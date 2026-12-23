import { and, asc, eq, inArray, notInArray } from "drizzle-orm";
import { db } from "@/db";
import { comments, notifications, users } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { getCurrentUser, requireAuth } from "@/lib/auth";
import { checkRateLimit, extractMentions, sanitizeText, verifySameOrigin } from "@/lib/security";
import { createCommentSchema } from "@/lib/validation";
import { getBlockedUserIds, getPostByIdForViewer, isBlockedBetween } from "@/services/social";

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

    const blockedIds = await getBlockedUserIds(viewer?.id ?? null);
    const conditions = [
      eq(comments.postId, id),
      eq(comments.isHidden, false),
      eq(users.isSuspended, false),
    ];
    if (blockedIds.length > 0) {
      conditions.push(notInArray(comments.authorId, blockedIds));
    }

    const rows = await db
      .select({
        id: comments.id,
        postId: comments.postId,
        parentId: comments.parentId,
        body: comments.body,
        createdAt: comments.createdAt,
        authorId: users.id,
        authorUsername: users.username,
        authorAvatarUrl: users.avatarUrl,
      })
      .from(comments)
      .innerJoin(users, eq(comments.authorId, users.id))
      .where(and(...conditions))
      .orderBy(asc(comments.createdAt));

    return jsonOk({
      comments: rows.map((r) => ({
        id: r.id,
        postId: r.postId,
        parentId: r.parentId,
        body: r.body,
        createdAt: r.createdAt.toISOString(),
        author: {
          id: r.authorId,
          username: r.authorUsername,
          avatarUrl: r.authorAvatarUrl,
        },
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const user = await requireAuth();
    const rl = checkRateLimit(`comment:${user.id}`, 30, 5 * 60 * 1000);
    if (!rl.allowed) {
      return jsonError("TOO_MANY_REQUESTS", 429);
    }

    const { id } = await context.params;
    const post = await getPostByIdForViewer(id, user.id);
    if (!post) {
      return jsonError("NOT_FOUND", 404);
    }

    const body = await req.json();
    const parsed = createCommentSchema.parse(body);
    const cleanBody = sanitizeText(parsed.body, 1000);
    if (!cleanBody) {
      return jsonError("EMPTY_COMMENT", 400);
    }

    const [created] = await db
      .insert(comments)
      .values({
        postId: id,
        authorId: user.id,
        parentId: parsed.parentId ?? null,
        body: cleanBody,
      })
      .returning();

    if (!created) {
      return jsonError("FAILED_CREATE_COMMENT", 500);
    }

    if (post.author.id !== user.id) {
      await db.insert(notifications).values({
        recipientId: post.author.id,
        actorId: user.id,
        type: "comment",
        postId: id,
        commentId: created.id,
      });
    }

    const mentionedUsernames = extractMentions(cleanBody);
    if (mentionedUsernames.length > 0) {
      const mentionedUsers = await db
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.username, mentionedUsernames));
      for (const target of mentionedUsers) {
        if (target.id === user.id || target.id === post.author.id) continue;
        if (await isBlockedBetween(user.id, target.id)) continue;
        await db.insert(notifications).values({
          recipientId: target.id,
          actorId: user.id,
          type: "mention",
          postId: id,
          commentId: created.id,
        });
      }
    }

    return jsonOk(
      {
        comment: {
          id: created.id,
          postId: created.postId,
          parentId: created.parentId,
          body: created.body,
          createdAt: created.createdAt.toISOString(),
          author: {
            id: user.id,
            username: user.username,
            avatarUrl: user.avatarUrl,
          },
        },
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
