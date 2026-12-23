import { eq, or } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { createSessionToken, hashPassword, setSessionCookie } from "@/lib/auth";
import { checkRateLimit, getClientIp, sanitizeText, verifySameOrigin } from "@/lib/security";
import { registerSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const ip = getClientIp(req);
    const rl = checkRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
    if (!rl.allowed) {
      return jsonError("TOO_MANY_REQUESTS", 429);
    }

    const body = await req.json();
    const parsed = registerSchema.parse(body);

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(or(eq(users.email, parsed.email), eq(users.username, parsed.username)))
      .limit(1);

    if (existing.length > 0) {
      return jsonError("ACCOUNT_ALREADY_EXISTS", 409);
    }

    const passwordHash = await hashPassword(parsed.password);

    const [created] = await db
      .insert(users)
      .values({
        username: parsed.username,
        email: parsed.email,
        passwordHash,
        fullName: sanitizeText(parsed.fullName, 80),
      })
      .returning({
        id: users.id,
        username: users.username,
        email: users.email,
        fullName: users.fullName,
        bio: users.bio,
        website: users.website,
        avatarUrl: users.avatarUrl,
        isPrivate: users.isPrivate,
        role: users.role,
      });

    if (!created) {
      return jsonError("REGISTRATION_FAILED", 500);
    }

    const token = await createSessionToken(created.id, created.role);
    await setSessionCookie(token);

    return jsonOk({ user: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
