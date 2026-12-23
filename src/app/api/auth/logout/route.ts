import { jsonError, jsonOk } from "@/lib/api-helpers";
import { clearSessionCookie } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return jsonError("INVALID_ORIGIN", 403);
  }
  await clearSessionCookie();
  return jsonOk({ success: true });
}
