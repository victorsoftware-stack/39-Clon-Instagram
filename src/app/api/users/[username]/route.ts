import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { blocks, follows, postMedia, posts, users } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { getCurrentUser } from "@/lib/auth";
import { canViewUserContent, isBlockedBetween } from "@/services/social";

export async function GET(
  _req: Request,
  context: { params: Promise<{ username: string }> }
) {
  try {
    const { username } = await context.params;
    const viewer = await getCurrentUser();
    const cleanUsername = username.toLowerCase();

    const [target] = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        bio: users.bio,
        website: users.website,
        avatarUrl: users.avatarUrl,
        isPrivate: users.isPrivate,
        isSuspended: users.isSuspended,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.username, cleanUsername))
      .limit(1);

    if (!target || target.isSuspended) {
      return jsonError("NOT_FOUND", 404);
    }

    if (viewer && viewer.id !== target.id && (await isBlockedBetween(viewer.id, target.id))) {
      // Check if viewer is the blocker so UI can show unblock option, otherwise 404
      const [viewerBlocked] = await db
        .select({ blockerId: blocks.blockerId })
        .from(blocks)
        .where(and(eq(blocks.blockerId, viewer.id), eq(blocks.blockedId, target.id)))
        .limit(1);

      if (!viewerBlocked) {
        return jsonError("NOT_FOUND", 404);
      }

      return jsonOk({
        profile: {
          id: target.id,
          username: target.username,
          fullName: target.fullName,
          bio: "",
          website: null,
          avatarUrl: target.avatarUrl,
          isPrivate: target.isPrivate,
          followersCount: 0,
          followingCount: 0,
          postsCount: 0,
          followStatus: "none",
          isBlockedByViewer: true,
          canViewPosts: false,
        },
        posts: [],
      });
    }

    const [followersRow, followingRow, postsCountRow, followRow] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(follows)
        .where(and(eq(follows.followingId, target.id), eq(follows.status, "accepted"))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(follows)
        .where(and(eq(follows.followerId, target.id), eq(follows.status, "accepted"))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(posts)
        .where(and(eq(posts.authorId, target.id), eq(posts.isHidden, false))),
      viewer && viewer.id !== target.id
        ? db
            .select({ status: follows.status })
            .from(follows)
            .where(and(eq(follows.followerId, viewer.id), eq(follows.followingId, target.id)))
            .limit(1)
        : Promise.resolve([]),
    ]);

    const canView = await canViewUserContent(viewer?.id ?? null, target);

    let gridPosts: Array<{
      id: string;
      caption: string;
      createdAt: string;
      coverUrl: string;
      mediaCount: number;
    }> = [];

    if (canView) {
      const userPosts = await db
        .select({
          id: posts.id,
          caption: posts.caption,
          createdAt: posts.createdAt,
        })
        .from(posts)
        .where(and(eq(posts.authorId, target.id), eq(posts.isHidden, false)))
        .orderBy(desc(posts.createdAt), desc(posts.id))
        .limit(36);

      if (userPosts.length > 0) {
        const mediaRows = await db
          .select({
            postId: postMedia.postId,
            url: postMedia.url,
            position: postMedia.position,
          })
          .from(postMedia)
          .where(
            inArray(
              postMedia.postId,
              userPosts.map((p) => p.id)
            )
          )
          .orderBy(postMedia.position);

        const mediaByPost = new Map<string, string[]>();
        for (const m of mediaRows) {
          const list = mediaByPost.get(m.postId) || [];
          list.push(m.url);
          mediaByPost.set(m.postId, list);
        }

        gridPosts = userPosts.map((p) => {
          const urls = mediaByPost.get(p.id) || [];
          return {
            id: p.id,
            caption: p.caption,
            createdAt: p.createdAt.toISOString(),
            coverUrl: urls[0] || "",
            mediaCount: urls.length,
          };
        });
      }
    }

    return jsonOk({
      profile: {
        id: target.id,
        username: target.username,
        fullName: target.fullName,
        bio: target.bio,
        website: target.website,
        avatarUrl: target.avatarUrl,
        isPrivate: target.isPrivate,
        followersCount: followersRow[0]?.count ?? 0,
        followingCount: followingRow[0]?.count ?? 0,
        postsCount: postsCountRow[0]?.count ?? 0,
        followStatus: followRow[0]?.status ?? "none",
        isBlockedByViewer: false,
        canViewPosts: canView,
      },
      posts: gridPosts,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
