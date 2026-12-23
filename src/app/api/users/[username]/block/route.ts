import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { blocks, follows, users } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { requireAuth } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security";

export async function POST(
  req: Request,
  context: { params: Promise<{ username: string }> }
) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const user = await requireAuth();
    const { username } = await context.params;

    const [target] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, username.toLowerCase()))
      .limit(1);

    if (!target) {
      return jsonError("NOT_FOUND", 404);
    }
    if (target.id === user.id) {
      return jsonError("CANNOT_BLOCK_SELF", 400);
    }

    const [existing] = await db
      .select({ blockerId: blocks.blockerId })
      .from(blocks)
      .where(and(eq(blocks.blockerId, user.id), eq(blocks.blockedId, target.id)))
      .limit(1);

    if (existing) {
      await db
        .delete(blocks)
        .where(and(eq(blocks.blockerId, user.id), eq(blocks.blockedId, target.id)));
      return jsonOk({ blocked: false });
    }

    await db
      .insert(blocks)
      .values({ blockerId: user.id, blockedId: target.id })
      .onConflictDoNothing();

    // Remove follows in both directions
    await db
      .delete(follows)
      .where(
        or(
          and(eq(follows.followerId, user.id), eq(follows.followingId, target.id)),
          and(eq(follows.followerId, target.id), eq(follows.followingId, user.id))
        )
      );

    return jsonOk({ blocked: true });
  } catch (err) {
    return handleApiError(err);
  }
}
