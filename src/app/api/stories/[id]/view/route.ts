import { db } from "@/db";
import { storyViews } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { requireAuth } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }
    const user = await requireAuth();
    const { id } = await context.params;

    await db
      .insert(storyViews)
      .values({ storyId: id, viewerId: user.id })
      .onConflictDoNothing();

    return jsonOk({ viewed: true });
  } catch (err) {
    return handleApiError(err);
  }
}
