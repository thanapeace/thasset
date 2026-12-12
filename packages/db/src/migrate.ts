import { fileURLToPath } from "node:url";
import path from "node:path";
import { createDb } from "./client";
import { migrateAndSeed } from "./migrator";

const here = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const db = createDb();
  await migrateAndSeed(db, path.join(here, "../drizzle"));
  console.log("migrations + seed done");
  await db.$client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
