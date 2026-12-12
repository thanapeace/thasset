import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

declare global {
  namespace NodeJS {
    interface Require {
      /** webpack's build-time require.context */
      context(dir: string, deep: boolean, filter: RegExp): { keys(): string[]; (id: string): unknown };
    }
  }
}

/**
 * The Drizzle migrations (SQL + journal) built into the bundle, written to a temp folder for the
 * migrator. For hosts that ship only dist/main.js (Vercel), where packages/db/drizzle isn't on disk.
 */
export function writeBundledMigrations(): string {
  const files = require.context("../../../../../packages/db/drizzle", true, /(\.sql|_journal\.json)$/);
  const dir = path.join(tmpdir(), "thasset-drizzle");
  for (const key of files.keys()) {
    const file = path.join(dir, key);
    mkdirSync(path.dirname(file), { recursive: true });
    const content = files(key);
    writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content));
  }
  return dir;
}
