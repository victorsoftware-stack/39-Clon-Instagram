import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { comments, posts, reports, users } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { requireModerator } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security";

const resolveReportSchema = z.object({
  reportId: z.string().uuid(),
  action: z.enum(["remove_content", "dismiss", "suspend_user"]),
});

export async function GET() {
  try {
    await requireModerator();

    const rows = await db
      .select({
        id: reports.id,
        targetType: reports.targetType,
        targetPostId: reports.targetPostId,
        targetCommentId: reports.targetCommentId,
        targetUserId: reports.targetUserId,
        reason: reports.reason,
        status: reports.status,
        createdAt: reports.createdAt,
        reporterUsername: users.username,
      })
      .from(reports)
      .innerJoin(users, eq(reports.reporterId, users.id))
      .orderBy(desc(reports.createdAt))
      .limit(50);

    return jsonOk({
      reports: rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const mod = await requireModerator();
    const body = await req.json();
    const parsed = resolveReportSchema.parse(body);

    const [report] = await db
      .select()
      .from(reports)
      .where(eq(reports.id, parsed.reportId))
      .limit(1);

    if (!report) {
      return jsonError("NOT_FOUND", 404);
    }

    if (parsed.action === "remove_content") {
      if (report.targetType === "post" && report.targetPostId) {
        await db
          .update(posts)
          .set({ isHidden: true })
          .where(eq(posts.id, report.targetPostId));
      } else if (report.targetType === "comment" && report.targetCommentId) {
        await db
          .update(comments)
          .set({ isHidden: true })
          .where(eq(comments.id, report.targetCommentId));
      }
    } else if (parsed.action === "suspend_user" && report.targetUserId) {
      await db
        .update(users)
        .set({ isSuspended: true })
        .where(eq(users.id, report.targetUserId));
    }

    const nextStatus = parsed.action === "dismiss" ? "dismissed" : "resolved_removed";
    const [updated] = await db
      .update(reports)
      .set({
        status: nextStatus,
        reviewedById: mod.id,
        reviewedAt: new Date(),
      })
      .where(eq(reports.id, report.id))
      .returning();

    return jsonOk({ report: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
