import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { getCurrentUser, requireAuth } from "@/lib/auth";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";
import { createPostSchema } from "@/lib/validation";
import { createPostWithTags, getFeedPosts } from "@/services/social";

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    const { searchParams } = new URL(req.url);
    const modeParam = searchParams.get("mode") || (user ? "following" : "explore");
    const mode =
      modeParam === "following" ||
      modeParam === "explore" ||
      modeParam === "hashtag" ||
      modeParam === "saved"
        ? modeParam
        : "explore";

    const hashtag = searchParams.get("tag") || undefined;
    const cursor = searchParams.get("cursor");
    const limit = Number(searchParams.get("limit") || "12");

    const result = await getFeedPosts({
      viewerId: user?.id ?? null,
      mode,
      hashtag,
      cursor,
      limit: Number.isFinite(limit) ? limit : 12,
    });

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const user = await requireAuth();
    const rl = checkRateLimit(`create_post:${user.id}`, 15, 10 * 60 * 1000);
    if (!rl.allowed) {
      return jsonError("TOO_MANY_REQUESTS", 429);
    }

    const body = await req.json();
    const parsed = createPostSchema.parse(body);

    const created = await createPostWithTags({
      authorId: user.id,
      caption: parsed.caption,
      location: parsed.location,
      media: parsed.media,
    });

    return jsonOk({ post: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
