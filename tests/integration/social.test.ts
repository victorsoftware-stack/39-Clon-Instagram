import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/db";
import { blocks, follows, posts, stories, users } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth";
import {
  canViewUserContent,
  createPostWithTags,
  getActiveStoriesForViewer,
  getFeedPosts,
  getPostByIdForViewer,
  isBlockedBetween,
  togglePostLike,
  togglePostSave,
} from "@/services/social";

const hasDatabase = !!process.env.DATABASE_URL;

describe.skipIf(!hasDatabase)("Social Graph & PostgreSQL Integration", () => {
  const createdUserIds: string[] = [];

  async function createTestUser(prefix: string, isPrivate = false) {
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const passwordHash = await hashPassword("TestPass123!");
    const [u] = await db
      .insert(users)
      .values({
        username: `${prefix}_${suffix}`.slice(0, 30),
        email: `${prefix}_${suffix}@test.lumia.app`,
        passwordHash,
        fullName: prefix,
        isPrivate,
      })
      .returning();
    if (!u) throw new Error("Failed to create test user");
    createdUserIds.push(u.id);
    return u;
  }

  afterAll(async () => {
    for (const id of createdUserIds) {
      await db.delete(users).where(eq(users.id, id));
    }
  });

  it("hashes and verifies passwords securely", async () => {
    const hash = await hashPassword("MySecretPassword99");
    expect(await verifyPassword("MySecretPassword99", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  });

  it("enforces private account visibility & follow approval", async () => {
    const privateOwner = await createTestUser("priv", true);
    const stranger = await createTestUser("stranger", false);

    const post = await createPostWithTags({
      authorId: privateOwner.id,
      caption: "Private shot #secret",
      media: [{ url: "/uploads/test.png" }],
    });

    // Stranger cannot view before follow
    expect(await canViewUserContent(stranger.id, privateOwner)).toBe(false);
    expect(await getPostByIdForViewer(post.id, stranger.id)).toBeNull();

    // Pending follow still cannot view
    await db.insert(follows).values({
      followerId: stranger.id,
      followingId: privateOwner.id,
      status: "pending",
    });
    expect(await canViewUserContent(stranger.id, privateOwner)).toBe(false);

    // Accepted follow grants access
    await db
      .update(follows)
      .set({ status: "accepted" })
      .where(
        and(
          eq(follows.followerId, stranger.id),
          eq(follows.followingId, privateOwner.id)
        )
      );
    expect(await canViewUserContent(stranger.id, privateOwner)).toBe(true);
    expect(await getPostByIdForViewer(post.id, stranger.id)).not.toBeNull();
  });

  it("maintains idempotent likes and saves without negative counts", async () => {
    const author = await createTestUser("author");
    const liker = await createTestUser("liker");

    const post = await createPostWithTags({
      authorId: author.id,
      caption: "Sunset #lumia",
      media: [{ url: "/uploads/test2.png" }],
    });

    const firstLike = await togglePostLike(liker.id, post.id);
    expect(firstLike).toEqual({ liked: true, likeCount: 1 });

    const unlike = await togglePostLike(liker.id, post.id);
    expect(unlike).toEqual({ liked: false, likeCount: 0 });

    const save1 = await togglePostSave(liker.id, post.id);
    expect(save1).toEqual({ saved: true });
    const save2 = await togglePostSave(liker.id, post.id);
    expect(save2).toEqual({ saved: false });
  });

  it("enforces bidirectional blocking and cursor pagination without duplicates", async () => {
    const alice = await createTestUser("alice");
    const bob = await createTestUser("bob");

    await db.insert(follows).values({
      followerId: alice.id,
      followingId: bob.id,
      status: "accepted",
    });

    const p1 = await createPostWithTags({
      authorId: bob.id,
      caption: "Post 1 #cursor",
      media: [{ url: "/uploads/1.png" }],
    });
    const p2 = await createPostWithTags({
      authorId: bob.id,
      caption: "Post 2 #cursor",
      media: [{ url: "/uploads/2.png" }],
    });

    const page1 = await getFeedPosts({
      viewerId: alice.id,
      mode: "following",
      limit: 1,
    });
    expect(page1.items.length).toBe(1);
    expect(page1.nextCursor).not.toBeNull();

    const page2 = await getFeedPosts({
      viewerId: alice.id,
      mode: "following",
      cursor: page1.nextCursor,
      limit: 1,
    });
    expect(page2.items.length).toBe(1);
    expect(page2.items[0]?.id).not.toBe(page1.items[0]?.id);
    expect([p1.id, p2.id]).toContain(page1.items[0]?.id);
    expect([p1.id, p2.id]).toContain(page2.items[0]?.id);

    // Block bob -> alice can no longer see bob's posts
    await db.insert(blocks).values({ blockerId: bob.id, blockedId: alice.id });
    expect(await isBlockedBetween(alice.id, bob.id)).toBe(true);

    const afterBlock = await getFeedPosts({
      viewerId: alice.id,
      mode: "following",
      limit: 10,
    });
    expect(afterBlock.items.some((i) => i.author.id === bob.id)).toBe(false);

    // Cleanup post rows explicitly if needed (cascade from users handles it)
    await db.delete(posts).where(eq(posts.authorId, bob.id));
  });

  it("filters out expired 24h stories", async () => {
    const storyteller = await createTestUser("story");
    const now = Date.now();

    await db.insert(stories).values([
      {
        authorId: storyteller.id,
        mediaUrl: "/uploads/active.png",
        caption: "Active",
        expiresAt: new Date(now + 3600_000),
      },
      {
        authorId: storyteller.id,
        mediaUrl: "/uploads/expired.png",
        caption: "Expired",
        expiresAt: new Date(now - 3600_000),
      },
    ]);

    const visible = await getActiveStoriesForViewer(storyteller.id);
    expect(visible.some((s) => s.caption === "Active")).toBe(true);
    expect(visible.some((s) => s.caption === "Expired")).toBe(false);
  });
});
