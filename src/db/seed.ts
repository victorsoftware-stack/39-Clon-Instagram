import { hashPassword } from "../lib/auth";
import { db } from "./index";
import {
  follows,
  hashtags,
  likes,
  postHashtags,
  postMedia,
  posts,
  stories,
  users,
} from "./schema";
import { eq } from "drizzle-orm";

async function main() {
  console.log("Seeding Lumia database...");

  const demoPasswordHash = await hashPassword("LumiaDemo2026!");

  const demoUsers = [
    {
      username: "lumia_admin",
      email: "admin@lumia.app",
      passwordHash: demoPasswordHash,
      fullName: "Lumia Moderation",
      bio: "Curating visual stories & keeping the community safe.",
      website: "https://lumia.app",
      avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&h=300&fit=crop",
      isPrivate: false,
      role: "ADMIN" as const,
    },
    {
      username: "elena_lens",
      email: "elena@lumia.app",
      passwordHash: demoPasswordHash,
      fullName: "Elena Vance",
      bio: "35mm street & golden hour photography. Madrid / Tokyo.",
      website: "https://unsplash.com",
      avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=300&h=300&fit=crop",
      isPrivate: false,
      role: "USER" as const,
    },
    {
      username: "mateo_frames",
      email: "mateo@lumia.app",
      passwordHash: demoPasswordHash,
      fullName: "Mateo Silva",
      bio: "Architecture, brutalism & minimal shadows.",
      website: "https://unsplash.com",
      avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&h=300&fit=crop",
      isPrivate: false,
      role: "USER" as const,
    },
    {
      username: "sora_analog",
      email: "sora@lumia.app",
      passwordHash: demoPasswordHash,
      fullName: "Sora Takahashi",
      bio: "Private film roll archive. Friends only.",
      website: null,
      avatarUrl: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=300&h=300&fit=crop",
      isPrivate: true,
      role: "USER" as const,
    },
  ];

  for (const u of demoUsers) {
    await db.insert(users).values(u).onConflictDoNothing();
  }

  const allUsers = await db.select().from(users);
  const byUsername = new Map(allUsers.map((u) => [u.username, u]));

  const elena = byUsername.get("elena_lens");
  const mateo = byUsername.get("mateo_frames");
  const sora = byUsername.get("sora_analog");
  const admin = byUsername.get("lumia_admin");

  if (!elena || !mateo || !sora || !admin) {
    throw new Error("Failed to seed base users");
  }

  // Follow relationships
  await db
    .insert(follows)
    .values([
      { followerId: elena.id, followingId: mateo.id, status: "accepted" },
      { followerId: mateo.id, followingId: elena.id, status: "accepted" },
      { followerId: admin.id, followingId: elena.id, status: "accepted" },
      { followerId: admin.id, followingId: mateo.id, status: "accepted" },
      { followerId: elena.id, followingId: sora.id, status: "pending" },
    ])
    .onConflictDoNothing();

  // Check if posts already exist
  const existingPosts = await db.select({ id: posts.id }).from(posts).limit(1);
  if (existingPosts.length === 0) {
    const samplePosts = [
      {
        authorId: elena.id,
        caption: "Golden hour reflections after the rain #streetphotography #goldenhour #madrid",
        location: "Madrid, Spain",
        media: [
          {
            url: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=1080&h=1080&fit=crop",
            altText: "Golden hour road through hills",
            aspectRatio: "1:1",
          },
          {
            url: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=1080&h=1080&fit=crop",
            altText: "Misty mountain valley at sunset",
            aspectRatio: "1:1",
          },
        ],
        tags: ["streetphotography", "goldenhour", "madrid"],
      },
      {
        authorId: mateo.id,
        caption: "Concrete lines & morning light #architecture #minimalism #bw",
        location: "CDMX",
        media: [
          {
            url: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1080&h=1350&fit=crop",
            altText: "Modern glass and concrete skyscraper facade",
            aspectRatio: "4:5",
          },
        ],
        tags: ["architecture", "minimalism", "bw"],
      },
      {
        authorId: elena.id,
        caption: "Quiet coffee before the city wakes up #analog #morninglight",
        location: "Shibuya, Tokyo",
        media: [
          {
            url: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=1080&h=1080&fit=crop",
            altText: "Artisan coffee cup on wooden table",
            aspectRatio: "1:1",
          },
        ],
        tags: ["analog", "morninglight"],
      },
      {
        authorId: sora.id,
        caption: "Private roll #04 - cherry blossoms at dusk #film #tokyo",
        location: "Kyoto",
        media: [
          {
            url: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=1080&h=1080&fit=crop",
            altText: "Kyoto street at dusk",
            aspectRatio: "1:1",
          },
        ],
        tags: ["film", "tokyo"],
      },
    ];

    for (const sp of samplePosts) {
      const [createdPost] = await db
        .insert(posts)
        .values({
          authorId: sp.authorId,
          caption: sp.caption,
          location: sp.location,
        })
        .returning();

      if (!createdPost) continue;

      await db.insert(postMedia).values(
        sp.media.map((m, idx) => ({
          postId: createdPost.id,
          url: m.url,
          altText: m.altText,
          aspectRatio: m.aspectRatio,
          position: idx,
        }))
      );

      for (const tag of sp.tags) {
        await db.insert(hashtags).values({ tag }).onConflictDoNothing();
        const [h] = await db
          .select({ id: hashtags.id })
          .from(hashtags)
          .where(eq(hashtags.tag, tag))
          .limit(1);
        if (h) {
          await db
            .insert(postHashtags)
            .values({ postId: createdPost.id, hashtagId: h.id })
            .onConflictDoNothing();
        }
      }

      if (sp.authorId === elena.id) {
        await db
          .insert(likes)
          .values({ userId: mateo.id, postId: createdPost.id })
          .onConflictDoNothing();
      }
    }

    // Active 24h stories
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await db.insert(stories).values([
      {
        authorId: elena.id,
        mediaUrl: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=900&h=1600&fit=crop",
        caption: "On set today with 35mm!",
        expiresAt,
      },
      {
        authorId: mateo.id,
        mediaUrl: "https://images.unsplash.com/photo-1513694203232-719a280e022f?w=900&h=1600&fit=crop",
        caption: "Studio light study",
        expiresAt,
      },
    ]);
  }

  console.log("Seed completed successfully!");
  process.exit(0);
}

main().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
