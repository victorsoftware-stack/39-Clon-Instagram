import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-helpers";
import { getCurrentUser, requireAuth } from "@/lib/auth";
import { sanitizeText, validateHttpsUrl, verifySameOrigin } from "@/lib/security";
import { updateProfileSchema } from "@/lib/validation";

export async function GET() {
  try {
    const user = await getCurrentUser();
    return jsonOk({ user });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    if (!verifySameOrigin(req)) {
      return jsonError("INVALID_ORIGIN", 403);
    }

    const currentUser = await requireAuth();
    const body = await req.json();
    const parsed = updateProfileSchema.parse(body);

    const updates: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (parsed.fullName !== undefined) {
      updates.fullName = sanitizeText(parsed.fullName, 80);
    }
    if (parsed.bio !== undefined) {
      updates.bio = sanitizeText(parsed.bio, 300);
    }
    if (parsed.website !== undefined) {
      updates.website = validateHttpsUrl(parsed.website);
    }
    if (parsed.isPrivate !== undefined) {
      updates.isPrivate = parsed.isPrivate;
    }
    if (parsed.avatarUrl !== undefined) {
      if (parsed.avatarUrl === null || parsed.avatarUrl === "") {
        updates.avatarUrl = null;
      } else if (
        parsed.avatarUrl.startsWith("/uploads/") ||
        validateHttpsUrl(parsed.avatarUrl) !== null
      ) {
        updates.avatarUrl = parsed.avatarUrl;
      } else {
        return jsonError("INVALID_AVATAR_URL", 400);
      }
    }

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, currentUser.id))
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

    return jsonOk({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
