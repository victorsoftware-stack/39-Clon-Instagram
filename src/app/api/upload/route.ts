import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { requireAuth } from "@/lib/auth";
import { validateAndSanitizeImage } from "@/lib/media-security";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";
import { getMediaStorage } from "@/lib/storage";

export async function POST(req: Request) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const user = await requireAuth();
    const rl = checkRateLimit(`upload:${user.id}`, 30, 10 * 60 * 1000);
    if (!rl.allowed) {
      return jsonError("TOO_MANY_REQUESTS", 429);
    }

    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return jsonError("FILE_REQUIRED", 400);
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let sanitized;
    try {
      sanitized = await validateAndSanitizeImage(buffer);
    } catch (e) {
      const code = e instanceof Error ? e.message : "INVALID_IMAGE";
      if (code === "FILE_TOO_LARGE") {
        return jsonError("FILE_TOO_LARGE", 413);
      }
      return jsonError(code, 400);
    }

    const storage = getMediaStorage();
    const stored = await storage.uploadImage(sanitized);

    return jsonOk(stored, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
