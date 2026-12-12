import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type DB = ReturnType<typeof createDb>;

/** Matches the docker compose defaults, so local dev against `pnpm docker:api`'s db needs no .env. */
export const DEFAULT_DATABASE_URL = "postgres://thasset:thasset@localhost:5432/thasset";

export function createDb(url = process.env.DATABASE_URL || DEFAULT_DATABASE_URL) {
  // onnotice: drop server NOTICEs (e.g. "schema drizzle already exists, skipping" on every migrate).
  // the session timezone follows the app's (TZ, set at start by the API), so SQL's current_date agrees with JS dates
  const tz = process.env.TZ && !process.env.TZ.startsWith(":") ? process.env.TZ : "Asia/Bangkok";
  const client = postgres(url, { max: 5, onnotice: () => {}, connection: { TimeZone: tz } });
  return drizzle(client, { schema });
}

const g = globalThis as unknown as { __thassetDb?: DB };

/** One pool per process (survives Next.js dev hot reloads). */
export function getDb(): DB {
  g.__thassetDb ??= createDb();
  return g.__thassetDb;
}
