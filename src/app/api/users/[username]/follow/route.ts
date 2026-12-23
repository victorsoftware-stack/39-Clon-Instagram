import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { follows, notifications, users } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { requireAuth } from "@/lib/auth";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";
import { isBlockedBetween } from "@/services/social";

export async function POST(
  req: Request,
  context: { params: Promise<{ username: string }> }
) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const user = await requireAuth();
    const rl = checkRateLimit(`follow:${user.id}`, 60, 10 * 60 * 1000);
    if (!rl.allowed) {
      return jsonError("TOO_MANY_REQUESTS", 429);
    }

    const { username } = await context.params;
    const [target] = await db
      .select({
        id: users.id,
        isPrivate: users.isPrivate,
        isSuspended: users.isSuspended,
      })
      .from(users)
      .where(eq(users.username, username.toLowerCase()))
      .limit(1);

    if (!target || target.isSuspended) {
      return jsonError("NOT_FOUND", 404);
    }

    if (target.id === user.id) {
      return jsonError("CANNOT_FOLLOW_SELF", 400);
    }

    if (await isBlockedBetween(user.id, target.id)) {
      return jsonError("USER_BLOCKED", 403);
    }

    const [existing] = await db
      .select({ status: follows.status })
      .from(follows)
      .where(and(eq(follows.followerId, user.id), eq(follows.followingId, target.id)))
      .limit(1);

    if (existing) {
      await db
        .delete(follows)
        .where(and(eq(follows.followerId, user.id), eq(follows.followingId, target.id)));
      return jsonOk({ status: "none" });
    }

    const nextStatus = target.isPrivate ? "pending" : "accepted";
    await db
      .insert(follows)
      .values({
        followerId: user.id,
        followingId: target.id,
        status: nextStatus,
      })
      .onConflictDoNothing();

    await db.insert(notifications).values({
      recipientId: target.id,
      actorId: user.id,
      type: nextStatus === "pending" ? "follow_request" : "follow",
    });

    return jsonOk({ status: nextStatus });
  } catch (err) {
    return handleApiError(err);
  }
}
