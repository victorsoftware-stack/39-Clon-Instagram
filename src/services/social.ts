import {
  and,
  desc,
  eq,
  gt,
  inArray,
  lt,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import {
  blocks,
  comments,
  follows,
  hashtags,
  likes,
  notifications,
  postHashtags,
  postMedia,
  posts,
  savedPosts,
  stories,
  storyViews,
  users,
} from "@/db/schema";
import { extractHashtags, extractMentions, sanitizeText } from "@/lib/security";

export interface PostFeedItem {
  id: string;
  caption: string;
  location: string | null;
  createdAt: string;
  author: {
    id: string;
    username: string;
    fullName: string;
    avatarUrl: string | null;
    isPrivate: boolean;
  };
  media: Array<{
    id: string;
    url: string;
    altText: string;
    aspectRatio: string;
    position: number;
  }>;
  likeCount: number;
  commentCount: number;
  isLiked: boolean;
  isSaved: boolean;
}

export function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`).toString("base64url");
}

export function decodeCursor(cursor: string | null | undefined): {
  createdAt: Date;
  id: string;
} | null {
  if (!cursor) return null;
  try {
    const raw = Buffer.from(cursor, "base64url").toString("utf8");
    const [dateStr, id] = raw.split("|");
    if (!dateStr || !id) return null;
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return null;
    return { createdAt: date, id };
  } catch {
    return null;
  }
}

export async function getBlockedUserIds(userId: string | null): Promise<string[]> {
  if (!userId) return [];
  const rows = await db
    .select({
      blockerId: blocks.blockerId,
      blockedId: blocks.blockedId,
    })
    .from(blocks)
    .where(or(eq(blocks.blockerId, userId), eq(blocks.blockedId, userId)));

  const ids = new Set<string>();
  for (const row of rows) {
    if (row.blockerId !== userId) ids.add(row.blockerId);
    if (row.blockedId !== userId) ids.add(row.blockedId);
  }
  return Array.from(ids);
}

export async function isBlockedBetween(userA: string, userB: string): Promise<boolean> {
  if (userA === userB) return false;
  const [found] = await db
    .select({ blockerId: blocks.blockerId })
    .from(blocks)
    .where(
      or(
        and(eq(blocks.blockerId, userA), eq(blocks.blockedId, userB)),
        and(eq(blocks.blockerId, userB), eq(blocks.blockedId, userA))
      )
    )
    .limit(1);
  return !!found;
}

export async function canViewUserContent(
  viewerId: string | null,
  targetUser: { id: string; isPrivate: boolean; isSuspended?: boolean }
): Promise<boolean> {
  if (targetUser.isSuspended) return false;
  if (viewerId && viewerId === targetUser.id) return true;
  if (viewerId && (await isBlockedBetween(viewerId, targetUser.id))) return false;
  if (!targetUser.isPrivate) return true;
  if (!viewerId) return false;

  const [follow] = await db
    .select({ status: follows.status })
    .from(follows)
    .where(
      and(
        eq(follows.followerId, viewerId),
        eq(follows.followingId, targetUser.id),
        eq(follows.status, "accepted")
      )
    )
    .limit(1);

  return !!follow;
}

async function hydratePosts(
  rawPosts: Array<{
    id: string;
    caption: string;
    location: string | null;
    createdAt: Date;
    authorId: string;
    authorUsername: string;
    authorFullName: string;
    authorAvatarUrl: string | null;
    authorIsPrivate: boolean;
  }>,
  viewerId: string | null
): Promise<PostFeedItem[]> {
  if (rawPosts.length === 0) return [];
  const postIds = rawPosts.map((p) => p.id);

  const [mediaRows, likeCounts, commentCounts, viewerLikes, viewerSaves] = await Promise.all([
    db
      .select({
        id: postMedia.id,
        postId: postMedia.postId,
        url: postMedia.url,
        altText: postMedia.altText,
        aspectRatio: postMedia.aspectRatio,
        position: postMedia.position,
      })
      .from(postMedia)
      .where(inArray(postMedia.postId, postIds))
      .orderBy(postMedia.position),
    db
      .select({
        postId: likes.postId,
        count: sql<number>`count(*)::int`,
      })
      .from(likes)
      .where(inArray(likes.postId, postIds))
      .groupBy(likes.postId),
    db
      .select({
        postId: comments.postId,
        count: sql<number>`count(*)::int`,
      })
      .from(comments)
      .where(and(inArray(comments.postId, postIds), eq(comments.isHidden, false)))
      .groupBy(comments.postId),
    viewerId
      ? db
          .select({ postId: likes.postId })
          .from(likes)
          .where(and(inArray(likes.postId, postIds), eq(likes.userId, viewerId)))
      : Promise.resolve([]),
    viewerId
      ? db
          .select({ postId: savedPosts.postId })
          .from(savedPosts)
          .where(and(inArray(savedPosts.postId, postIds), eq(savedPosts.userId, viewerId)))
      : Promise.resolve([]),
  ]);

  const mediaMap = new Map<string, PostFeedItem["media"]>();
  for (const m of mediaRows) {
    const list = mediaMap.get(m.postId) || [];
    list.push({
      id: m.id,
      url: m.url,
      altText: m.altText,
      aspectRatio: m.aspectRatio,
      position: m.position,
    });
    mediaMap.set(m.postId, list);
  }

  const likeMap = new Map(likeCounts.map((r) => [r.postId, r.count]));
  const commentMap = new Map(commentCounts.map((r) => [r.postId, r.count]));
  const likedSet = new Set(viewerLikes.map((r) => r.postId));
  const savedSet = new Set(viewerSaves.map((r) => r.postId));

  return rawPosts.map((p) => ({
    id: p.id,
    caption: p.caption,
    location: p.location,
    createdAt: p.createdAt.toISOString(),
    author: {
      id: p.authorId,
      username: p.authorUsername,
      fullName: p.authorFullName,
      avatarUrl: p.authorAvatarUrl,
      isPrivate: p.authorIsPrivate,
    },
    media: mediaMap.get(p.id) || [],
    likeCount: likeMap.get(p.id) ?? 0,
    commentCount: commentMap.get(p.id) ?? 0,
    isLiked: likedSet.has(p.id),
    isSaved: savedSet.has(p.id),
  }));
}

export async function getFeedPosts(options: {
  viewerId: string | null;
  mode: "following" | "explore" | "hashtag" | "saved";
  hashtag?: string;
  cursor?: string | null;
  limit?: number;
}): Promise<{ items: PostFeedItem[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(options.limit ?? 12, 1), 30);
  const parsedCursor = decodeCursor(options.cursor);
  const blockedIds = await getBlockedUserIds(options.viewerId);

  const baseConditions = [eq(posts.isHidden, false), eq(users.isSuspended, false)];

  if (blockedIds.length > 0) {
    baseConditions.push(notInArray(posts.authorId, blockedIds));
  }

  if (parsedCursor) {
    const cursorCond = or(
      lt(posts.createdAt, parsedCursor.createdAt),
      and(eq(posts.createdAt, parsedCursor.createdAt), lt(posts.id, parsedCursor.id))
    );
    if (cursorCond) baseConditions.push(cursorCond);
  }

  if (options.mode === "following") {
    if (!options.viewerId) {
      return { items: [], nextCursor: null };
    }
    const followingRows = await db
      .select({ followingId: follows.followingId })
      .from(follows)
      .where(and(eq(follows.followerId, options.viewerId), eq(follows.status, "accepted")));
    const allowedAuthorIds = [
      options.viewerId,
      ...followingRows.map((f) => f.followingId),
    ].filter((id) => !blockedIds.includes(id));

    if (allowedAuthorIds.length === 0) {
      return { items: [], nextCursor: null };
    }
    baseConditions.push(inArray(posts.authorId, allowedAuthorIds));
  } else if (options.mode === "explore") {
    baseConditions.push(eq(users.isPrivate, false));
  } else if (options.mode === "hashtag") {
    const cleanTag = (options.hashtag || "").toLowerCase().replace(/^#/, "");
    if (!cleanTag) return { items: [], nextCursor: null };
    const [tagRow] = await db
      .select({ id: hashtags.id })
      .from(hashtags)
      .where(eq(hashtags.tag, cleanTag))
      .limit(1);
    if (!tagRow) return { items: [], nextCursor: null };

    const taggedPosts = await db
      .select({ postId: postHashtags.postId })
      .from(postHashtags)
      .where(eq(postHashtags.hashtagId, tagRow.id));
    if (taggedPosts.length === 0) return { items: [], nextCursor: null };

    baseConditions.push(
      inArray(
        posts.id,
        taggedPosts.map((t) => t.postId)
      )
    );
    baseConditions.push(eq(users.isPrivate, false));
  } else if (options.mode === "saved") {
    if (!options.viewerId) return { items: [], nextCursor: null };
    const savedRows = await db
      .select({ postId: savedPosts.postId })
      .from(savedPosts)
      .where(eq(savedPosts.userId, options.viewerId));
    if (savedRows.length === 0) return { items: [], nextCursor: null };
    baseConditions.push(
      inArray(
        posts.id,
        savedRows.map((s) => s.postId)
      )
    );
  }

  const rows = await db
    .select({
      id: posts.id,
      caption: posts.caption,
      location: posts.location,
      createdAt: posts.createdAt,
      authorId: users.id,
      authorUsername: users.username,
      authorFullName: users.fullName,
      authorAvatarUrl: users.avatarUrl,
      authorIsPrivate: users.isPrivate,
    })
    .from(posts)
    .innerJoin(users, eq(posts.authorId, users.id))
    .where(and(...baseConditions))
    .orderBy(desc(posts.createdAt), desc(posts.id))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const sliced = hasMore ? rows.slice(0, limit) : rows;
  const items = await hydratePosts(sliced, options.viewerId);

  const last = sliced[sliced.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null;

  return { items, nextCursor };
}

export async function getPostByIdForViewer(
  postId: string,
  viewerId: string | null
): Promise<PostFeedItem | null> {
  const [row] = await db
    .select({
      id: posts.id,
      caption: posts.caption,
      location: posts.location,
      isHidden: posts.isHidden,
      createdAt: posts.createdAt,
      authorId: users.id,
      authorUsername: users.username,
      authorFullName: users.fullName,
      authorAvatarUrl: users.avatarUrl,
      authorIsPrivate: users.isPrivate,
      authorIsSuspended: users.isSuspended,
    })
    .from(posts)
    .innerJoin(users, eq(posts.authorId, users.id))
    .where(eq(posts.id, postId))
    .limit(1);

  if (!row || row.isHidden || row.authorIsSuspended) return null;

  const allowed = await canViewUserContent(viewerId, {
    id: row.authorId,
    isPrivate: row.authorIsPrivate,
    isSuspended: row.authorIsSuspended,
  });
  if (!allowed) return null;

  const hydrated = await hydratePosts([row], viewerId);
  return hydrated[0] ?? null;
}

export async function createPostWithTags(input: {
  authorId: string;
  caption: string;
  location?: string | null;
  media: Array<{
    url: string;
    publicId?: string | null;
    altText?: string;
    aspectRatio?: string;
    width?: number | null;
    height?: number | null;
  }>;
}) {
  const cleanCaption = sanitizeText(input.caption, 2200);
  const cleanLocation = input.location ? sanitizeText(input.location, 120) : null;

  const [created] = await db
    .insert(posts)
    .values({
      authorId: input.authorId,
      caption: cleanCaption,
      location: cleanLocation,
    })
    .returning();

  if (!created) throw new Error("FAILED_CREATE_POST");

  await db.insert(postMedia).values(
    input.media.map((m, idx) => ({
      postId: created.id,
      url: m.url,
      publicId: m.publicId ?? null,
      altText: sanitizeText(m.altText || "", 300),
      aspectRatio: m.aspectRatio || "1:1",
      position: idx,
      width: m.width ?? null,
      height: m.height ?? null,
    }))
  );

  // Extract & link hashtags
  const tags = extractHashtags(cleanCaption);
  for (const tag of tags) {
    const [existingTag] = await db
      .select({ id: hashtags.id })
      .from(hashtags)
      .where(eq(hashtags.tag, tag))
      .limit(1);

    let hashtagId = existingTag?.id;
    if (!hashtagId) {
      const [insertedTag] = await db
        .insert(hashtags)
        .values({ tag })
        .onConflictDoNothing()
        .returning({ id: hashtags.id });
      if (insertedTag) {
        hashtagId = insertedTag.id;
      } else {
        const [refetched] = await db
          .select({ id: hashtags.id })
          .from(hashtags)
          .where(eq(hashtags.tag, tag))
          .limit(1);
        hashtagId = refetched?.id;
      }
    }

    if (hashtagId) {
      await db
        .insert(postHashtags)
        .values({ postId: created.id, hashtagId })
        .onConflictDoNothing();
    }
  }

  // Extract & notify mentions
  const mentionedUsernames = extractMentions(cleanCaption);
  if (mentionedUsernames.length > 0) {
    const mentionedUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(inArray(users.username, mentionedUsernames));

    for (const target of mentionedUsers) {
      if (target.id === input.authorId) continue;
      if (await isBlockedBetween(input.authorId, target.id)) continue;
      await db.insert(notifications).values({
        recipientId: target.id,
        actorId: input.authorId,
        type: "mention",
        postId: created.id,
      });
    }
  }

  return created;
}

export async function togglePostLike(userId: string, postId: string) {
  const post = await getPostByIdForViewer(postId, userId);
  if (!post) throw new Error("NOT_FOUND");

  const [existing] = await db
    .select({ postId: likes.postId })
    .from(likes)
    .where(and(eq(likes.userId, userId), eq(likes.postId, postId)))
    .limit(1);

  let liked: boolean;
  if (existing) {
    await db.delete(likes).where(and(eq(likes.userId, userId), eq(likes.postId, postId)));
    liked = false;
  } else {
    await db.insert(likes).values({ userId, postId }).onConflictDoNothing();
    liked = true;
    if (post.author.id !== userId) {
      await db.insert(notifications).values({
        recipientId: post.author.id,
        actorId: userId,
        type: "like",
        postId,
      });
    }
  }

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(likes)
    .where(eq(likes.postId, postId));

  return { liked, likeCount: countRow?.count ?? 0 };
}

export async function togglePostSave(
  userId: string,
  postId: string,
  collectionName = "All"
) {
  const post = await getPostByIdForViewer(postId, userId);
  if (!post) throw new Error("NOT_FOUND");

  const [existing] = await db
    .select({ postId: savedPosts.postId })
    .from(savedPosts)
    .where(and(eq(savedPosts.userId, userId), eq(savedPosts.postId, postId)))
    .limit(1);

  if (existing) {
    await db
      .delete(savedPosts)
      .where(and(eq(savedPosts.userId, userId), eq(savedPosts.postId, postId)));
    return { saved: false };
  }

  await db
    .insert(savedPosts)
    .values({
      userId,
      postId,
      collectionName: sanitizeText(collectionName, 60) || "All",
    })
    .onConflictDoNothing();
  return { saved: true };
}

export async function getActiveStoriesForViewer(viewerId: string | null) {
  if (!viewerId) return [];
  const now = new Date();
  const blockedIds = await getBlockedUserIds(viewerId);
  const followingRows = await db
    .select({ followingId: follows.followingId })
    .from(follows)
    .where(and(eq(follows.followerId, viewerId), eq(follows.status, "accepted")));

  const allowedIds = [viewerId, ...followingRows.map((f) => f.followingId)].filter(
    (id) => !blockedIds.includes(id)
  );
  if (allowedIds.length === 0) return [];

  const rows = await db
    .select({
      id: stories.id,
      mediaUrl: stories.mediaUrl,
      caption: stories.caption,
      expiresAt: stories.expiresAt,
      createdAt: stories.createdAt,
      authorId: users.id,
      authorUsername: users.username,
      authorAvatarUrl: users.avatarUrl,
    })
    .from(stories)
    .innerJoin(users, eq(stories.authorId, users.id))
    .where(
      and(
        inArray(stories.authorId, allowedIds),
        gt(stories.expiresAt, now),
        eq(users.isSuspended, false)
      )
    )
    .orderBy(desc(stories.createdAt));

  if (rows.length === 0) return [];

  const viewedRows = await db
    .select({ storyId: storyViews.storyId })
    .from(storyViews)
    .where(
      and(
        eq(storyViews.viewerId, viewerId),
        inArray(
          storyViews.storyId,
          rows.map((r) => r.id)
        )
      )
    );
  const viewedSet = new Set(viewedRows.map((v) => v.storyId));

  return rows.map((r) => ({
    id: r.id,
    mediaUrl: r.mediaUrl,
    caption: r.caption,
    expiresAt: r.expiresAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
    viewed: viewedSet.has(r.id),
    author: {
      id: r.authorId,
      username: r.authorUsername,
      avatarUrl: r.authorAvatarUrl,
    },
  }));
}
