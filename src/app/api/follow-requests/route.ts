import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { follows, notifications, users } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { requireAuth } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security";

const respondSchema = z.object({
  requesterId: z.string().uuid(),
  action: z.enum(["accept", "reject"]),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const rows = await db
      .select({
        followerId: users.id,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        createdAt: follows.createdAt,
      })
      .from(follows)
      .innerJoin(users, eq(follows.followerId, users.id))
      .where(and(eq(follows.followingId, user.id), eq(follows.status, "pending")))
      .orderBy(desc(follows.createdAt));

    return jsonOk({
      requests: rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const user = await requireAuth();
    const body = await req.json();
    const parsed = respondSchema.parse(body);

    const [existing] = await db
      .select({ status: follows.status })
      .from(follows)
      .where(
        and(
          eq(follows.followerId, parsed.requesterId),
          eq(follows.followingId, user.id),
          eq(follows.status, "pending")
        )
      )
      .limit(1);

    if (!existing) {
      return jsonError("NOT_FOUND", 404);
    }

    if (parsed.action === "reject") {
      await db
        .delete(follows)
        .where(
          and(
            eq(follows.followerId, parsed.requesterId),
            eq(follows.followingId, user.id)
          )
        );
      return jsonOk({ status: "rejected" });
    }

    await db
      .update(follows)
      .set({ status: "accepted" })
      .where(
        and(
          eq(follows.followerId, parsed.requesterId),
          eq(follows.followingId, user.id)
        )
      );

    await db.insert(notifications).values({
      recipientId: parsed.requesterId,
      actorId: user.id,
      type: "follow_accepted",
    });

    return jsonOk({ status: "accepted" });
  } catch (err) {
    return handleApiError(err);
  }
}
