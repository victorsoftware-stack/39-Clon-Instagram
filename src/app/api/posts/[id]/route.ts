import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { postMedia, posts } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { getCurrentUser, requireAuth } from "@/lib/auth";
import { sanitizeText, verifySameOrigin } from "@/lib/security";
import { getMediaStorage } from "@/lib/storage";
import { getPostByIdForViewer } from "@/services/social";

const updatePostSchema = z.object({
  caption: z.string().max(2200).optional(),
  location: z.string().max(120).optional().nullable(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const viewer = await getCurrentUser();
    const post = await getPostByIdForViewer(id, viewer?.id ?? null);
    if (!post) {
      return jsonError("NOT_FOUND", 404);
    }
    return jsonOk({ post });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const { id } = await context.params;
    const user = await requireAuth();
    const body = await req.json();
    const parsed = updatePostSchema.parse(body);

    const [existing] = await db
      .select({ id: posts.id, authorId: posts.authorId })
      .from(posts)
      .where(eq(posts.id, id))
      .limit(1);

    if (!existing) {
      return jsonError("NOT_FOUND", 404);
    }
    if (existing.authorId !== user.id) {
      return jsonError("FORBIDDEN", 403);
    }

    const updates: Partial<typeof posts.$inferInsert> = { updatedAt: new Date() };
    if (parsed.caption !== undefined) {
      updates.caption = sanitizeText(parsed.caption, 2200);
    }
    if (parsed.location !== undefined) {
      updates.location = parsed.location ? sanitizeText(parsed.location, 120) : null;
    }

    const [updated] = await db
      .update(posts)
      .set(updates)
      .where(eq(posts.id, id))
      .returning();

    return jsonOk({ post: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const { id } = await context.params;
    const user = await requireAuth();

    const [existing] = await db
      .select({ id: posts.id, authorId: posts.authorId })
      .from(posts)
      .where(eq(posts.id, id))
      .limit(1);

    if (!existing) {
      return jsonError("NOT_FOUND", 404);
    }

    const isMod = user.role === "MODERATOR" || user.role === "ADMIN";
    if (existing.authorId !== user.id && !isMod) {
      return jsonError("FORBIDDEN", 403);
    }

    const mediaRows = await db
      .select({ publicId: postMedia.publicId })
      .from(postMedia)
      .where(eq(postMedia.postId, id));

    await db.delete(posts).where(eq(posts.id, id));

    const storage = getMediaStorage();
    for (const m of mediaRows) {
      if (m.publicId) {
        await storage.deleteImage(m.publicId);
      }
    }

    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
