import { eq, or } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { createSessionToken, setSessionCookie, verifyPassword } from "@/lib/auth";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";
import { loginSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const ip = getClientIp(req);
    const rl = checkRateLimit(`login:${ip}`, 20, 15 * 60 * 1000);
    if (!rl.allowed) {
      return jsonError("TOO_MANY_REQUESTS", 429);
    }

    const body = await req.json();
    const parsed = loginSchema.parse(body);
    const identifier = parsed.identifier.trim().toLowerCase();

    const [user] = await db
      .select()
      .from(users)
      .where(or(eq(users.email, identifier), eq(users.username, identifier)))
      .limit(1);

    if (!user) {
      return jsonError("INVALID_CREDENTIALS", 401);
    }

    if (user.isSuspended) {
      return jsonError("ACCOUNT_SUSPENDED", 403);
    }

    const valid = await verifyPassword(parsed.password, user.passwordHash);
    if (!valid) {
      return jsonError("INVALID_CREDENTIALS", 401);
    }

    const token = await createSessionToken(user.id, user.role);
    await setSessionCookie(token);

    return jsonOk({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        bio: user.bio,
        website: user.website,
        avatarUrl: user.avatarUrl,
        isPrivate: user.isPrivate,
        role: user.role,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
