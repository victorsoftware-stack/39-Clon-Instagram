import { db } from "@/db";
import { reports } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { requireAuth } from "@/lib/auth";
import { checkRateLimit, sanitizeText, verifySameOrigin } from "@/lib/security";
import { createReportSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const user = await requireAuth();
    const rl = checkRateLimit(`report:${user.id}`, 10, 15 * 60 * 1000);
    if (!rl.allowed) {
      return jsonError("TOO_MANY_REQUESTS", 429);
    }

    const body = await req.json();
    const parsed = createReportSchema.parse(body);

    const [created] = await db
      .insert(reports)
      .values({
        reporterId: user.id,
        targetType: parsed.targetType,
        targetPostId: parsed.targetPostId ?? null,
        targetCommentId: parsed.targetCommentId ?? null,
        targetUserId: parsed.targetUserId ?? null,
        reason: sanitizeText(parsed.reason, 500),
      })
      .returning();

    return jsonOk({ report: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
