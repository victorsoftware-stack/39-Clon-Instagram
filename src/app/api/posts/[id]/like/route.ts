import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { requireAuth } from "@/lib/auth";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";
import { togglePostLike } from "@/services/social";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }
    const user = await requireAuth();
    const rl = checkRateLimit(`like:${user.id}`, 120, 60 * 1000);
    if (!rl.allowed) {
      return jsonError("TOO_MANY_REQUESTS", 429);
    }

    const { id } = await context.params;
    const result = await togglePostLike(user.id, id);
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
