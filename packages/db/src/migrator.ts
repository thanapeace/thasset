import { migrate } from "drizzle-orm/postgres-js/migrator";
import type { DB } from "./client";
import { seed } from "./seed-data";

/** Apply Drizzle migrations from `migrationsFolder`, then the idempotent seed. */
export async function migrateAndSeed(db: DB, migrationsFolder: string) {
  await migrate(db, { migrationsFolder });
  await seed(db);
}
