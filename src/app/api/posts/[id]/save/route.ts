import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { requireAuth } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security";
import { togglePostSave } from "@/services/social";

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

    let collectionName = "All";
    try {
      const body = (await req.json()) as { collectionName?: string };
      if (body?.collectionName) collectionName = body.collectionName;
    } catch {
      // Optional body
    }

    const result = await togglePostSave(user.id, id, collectionName);
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
