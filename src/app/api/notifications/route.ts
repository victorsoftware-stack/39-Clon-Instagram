import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { notifications, users } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { requireAuth } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security";

export async function GET() {
  try {
    const user = await requireAuth();

    const [rows, unreadRow] = await Promise.all([
      db
        .select({
          id: notifications.id,
          type: notifications.type,
          postId: notifications.postId,
          commentId: notifications.commentId,
          isRead: notifications.isRead,
          createdAt: notifications.createdAt,
          actorId: users.id,
          actorUsername: users.username,
          actorAvatarUrl: users.avatarUrl,
        })
        .from(notifications)
        .innerJoin(users, eq(notifications.actorId, users.id))
        .where(eq(notifications.recipientId, user.id))
        .orderBy(desc(notifications.createdAt))
        .limit(40),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(and(eq(notifications.recipientId, user.id), eq(notifications.isRead, false))),
    ]);

    return jsonOk({
      unreadCount: unreadRow[0]?.count ?? 0,
      notifications: rows.map((r) => ({
        id: r.id,
        type: r.type,
        postId: r.postId,
        commentId: r.commentId,
        isRead: r.isRead,
        createdAt: r.createdAt.toISOString(),
        actor: {
          id: r.actorId,
          username: r.actorUsername,
          avatarUrl: r.actorAvatarUrl,
        },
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

    const user = await requireAuth();
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.recipientId, user.id), eq(notifications.isRead, false)));

    return jsonOk({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
