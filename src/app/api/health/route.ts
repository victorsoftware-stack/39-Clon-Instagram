import { sql } from "drizzle-orm";
import { db } from "@/db";
import { jsonError, jsonOk } from "@/lib/api-helpers";

export async function GET() {
  try {
    await db.execute(sql`SELECT 1`);
    return jsonOk({ status: "ok", database: "connected", timestamp: new Date().toISOString() });
  } catch (err) {
    console.error("[HEALTH_CHECK_ERROR]", err);
    return jsonError("DATABASE_UNAVAILABLE", 503);
  }
}
