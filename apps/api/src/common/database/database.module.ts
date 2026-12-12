import { Global, Inject, Logger, Module, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import { getDb, type DB } from "@thasset/db";
import { migrateAndSeed } from "@thasset/db/migrator";
import { env } from "@/common/configs/configuration";
import { writeBundledMigrations } from "./bundled-migrations";

/** Injection token for the Drizzle client: `@Inject(DATABASE) private readonly db: DB`. */
export const DATABASE = Symbol("DATABASE");

@Global()
@Module({
  providers: [{ provide: DATABASE, useFactory: () => getDb() }],
  exports: [DATABASE],
})
export class DatabaseModule implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger("Database");

  constructor(@Inject(DATABASE) private readonly db: DB) {}

  async onModuleInit() {
    if (!env.migrateOnStart) return;
    // Vercel ships only dist/main.js, so use the migrations built into the bundle
    const dir = process.env.VERCEL && !process.env.MIGRATIONS_DIR ? writeBundledMigrations() : env.migrationsDir;
    this.logger.log(`applying migrations from ${dir}`);
    await migrateAndSeed(this.db, dir);
    this.logger.log("migrations + seed done");
  }

  async onApplicationShutdown() {
    await this.db.$client.end({ timeout: 5 });
  }
}
