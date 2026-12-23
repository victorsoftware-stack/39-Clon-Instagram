import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type DrizzleDb = ReturnType<typeof drizzlePostgres<typeof schema>>;

const globalForDb = globalThis as unknown as {
  db?: DrizzleDb;
};

function createDb(): DrizzleDb {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL environment variable is not set");
  }

  const isNeon = url.includes("neon.tech");
  if (isNeon) {
    const sql = neon(url);
    return drizzleNeon(sql, { schema }) as unknown as DrizzleDb;
  }

  const client = postgres(url, {
    max: process.env.NODE_ENV === "production" ? 5 : 10,
  });
  return drizzlePostgres(client, { schema });
}

export const db: DrizzleDb = new Proxy({} as DrizzleDb, {
  get(_target, prop, receiver) {
    if (!globalForDb.db) {
      globalForDb.db = createDb();
    }
    return Reflect.get(globalForDb.db, prop, receiver);
  },
});

export type Database = DrizzleDb;
