import { eq } from "drizzle-orm";
import { db } from "@/db";
import { comments, posts } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { requireAuth } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const user = await requireAuth();
    const { id } = await context.params;

    const [comment] = await db
      .select({
        id: comments.id,
        authorId: comments.authorId,
        postId: comments.postId,
      })
      .from(comments)
      .where(eq(comments.id, id))
      .limit(1);

    if (!comment) {
      return jsonError("NOT_FOUND", 404);
    }

    const [post] = await db
      .select({ authorId: posts.authorId })
      .from(posts)
      .where(eq(posts.id, comment.postId))
      .limit(1);

    const isMod = user.role === "MODERATOR" || user.role === "ADMIN";
    if (
      comment.authorId !== user.id &&
      post?.authorId !== user.id &&
      !isMod
    ) {
      return jsonError("FORBIDDEN", 403);
    }

    await db.delete(comments).where(eq(comments.id, id));
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
