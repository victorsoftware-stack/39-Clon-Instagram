import { and, eq, ilike, notInArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { hashtags, postHashtags, users } from "@/db/schema";
import { handleApiError, jsonOk } from "@/lib/api-helpers";
import { getCurrentUser } from "@/lib/auth";
import { getBlockedUserIds } from "@/services/social";

export async function GET(req: Request) {
  try {
    const viewer = await getCurrentUser();
    const { searchParams } = new URL(req.url);
    const rawQ = (searchParams.get("q") || "").trim();

    if (!rawQ) {
      // Return suggested public users when query is empty
      const blockedIds = await getBlockedUserIds(viewer?.id ?? null);
      const excludeIds = viewer ? [viewer.id, ...blockedIds] : blockedIds;

      const conditions = [eq(users.isSuspended, false)];
      if (excludeIds.length > 0) {
        conditions.push(notInArray(users.id, excludeIds));
      }

      const suggested = await db
        .select({
          id: users.id,
          username: users.username,
          fullName: users.fullName,
          avatarUrl: users.avatarUrl,
          isPrivate: users.isPrivate,
        })
        .from(users)
        .where(and(...conditions))
        .limit(6);

      return jsonOk({ users: suggested, hashtags: [] });
    }

    const cleanQ = rawQ.replace(/^[@#]/, "").toLowerCase();
    const pattern = `%${cleanQ}%`;
    const blockedIds = await getBlockedUserIds(viewer?.id ?? null);

    const userConditions = [
      eq(users.isSuspended, false),
      or(ilike(users.username, pattern), ilike(users.fullName, pattern)),
    ];
    if (blockedIds.length > 0) {
      userConditions.push(notInArray(users.id, blockedIds));
    }

    const [matchedUsers, matchedHashtags] = await Promise.all([
      db
        .select({
          id: users.id,
          username: users.username,
          fullName: users.fullName,
          avatarUrl: users.avatarUrl,
          isPrivate: users.isPrivate,
        })
        .from(users)
        .where(and(...userConditions))
        .limit(10),
      db
        .select({
          id: hashtags.id,
          tag: hashtags.tag,
          postCount: sql<number>`count(${postHashtags.postId})::int`,
        })
        .from(hashtags)
        .leftJoin(postHashtags, eq(hashtags.id, postHashtags.hashtagId))
        .where(ilike(hashtags.tag, pattern))
        .groupBy(hashtags.id)
        .limit(10),
    ]);

    return jsonOk({ users: matchedUsers, hashtags: matchedHashtags });
  } catch (err) {
    return handleApiError(err);
  }
}
