import { db } from "@/db";
import { stories } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { getCurrentUser, requireAuth } from "@/lib/auth";
import { checkRateLimit, sanitizeText, verifySameOrigin } from "@/lib/security";
import { createStorySchema } from "@/lib/validation";
import { getActiveStoriesForViewer } from "@/services/social";

export async function GET() {
  try {
    const user = await getCurrentUser();
    const list = await getActiveStoriesForViewer(user?.id ?? null);
    return jsonOk({ stories: list });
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
    const rl = checkRateLimit(`story:${user.id}`, 10, 10 * 60 * 1000);
    if (!rl.allowed) {
      return jsonError("TOO_MANY_REQUESTS", 429);
    }

    const body = await req.json();
    const parsed = createStorySchema.parse(body);

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const [created] = await db
      .insert(stories)
      .values({
        authorId: user.id,
        mediaUrl: parsed.mediaUrl,
        caption: parsed.caption ? sanitizeText(parsed.caption, 200) : null,
        expiresAt,
      })
      .returning();

    return jsonOk({ story: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
