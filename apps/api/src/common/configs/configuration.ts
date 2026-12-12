import { appTimezone } from "@thasset/shared";
import path from "node:path";

/** Runtime settings, read lazily so ConfigModule has loaded .env first. */
export const env = {
  get port() { return Number(process.env.PORT ?? process.env.API_PORT ?? 3130); },
  get host() { return process.env.HOST ?? "0.0.0.0"; },
  /** Optional: password for the "admin" user (e.g. data from before accounts existed). */
  get envPassword() { return process.env.APP_PASSWORD || ""; },
  /** Optional: token signing secret; default generated once and stored in the DB. */
  get envSessionSecret() { return process.env.SESSION_SECRET || ""; },
  /** GUEST_ONLY=true: no accounts. Everyone is a guest; register / login / Google / password are refused. */
  /** Shared with the web client when it runs on another host: lets the API rate-limit per visitor (X-Visitor-IP). */
  /** Protects POST /v1/cron/:job (called by Vercel Cron through the web client). Empty = endpoint off. */
  get cronSecret() { return process.env.CRON_SECRET || ""; },
  /** Running as Vercel functions: no long-lived process, so no in-process timers (Vercel Cron calls /v1/cron/:job). */
  get serverless() { return Boolean(process.env.VERCEL); },
  get clientSharedSecret() { return process.env.CLIENT_SHARED_SECRET || ""; },
  /** ADMIN_ONLY_LOGIN=true: no sign-up; only admins sign in (password, or a Google id already linked to an admin). Guests still work. */
  get adminOnlyLogin() { return process.env.ADMIN_ONLY_LOGIN === "true"; },
  /** DEMO_USERNAME: a shared demo account that may sign in with a password even when ADMIN_ONLY_LOGIN is on;
   *  its password, Google link and the account itself can't be changed by whoever is signed in. */
  get demoUsername() { return (process.env.DEMO_USERNAME || "").trim().toLowerCase(); },
  isDemo(username: string | null | undefined) { return Boolean(this.demoUsername) && username === this.demoUsername; },
  get guestOnly() { return process.env.GUEST_ONLY === "true"; },
  /** Guest accounts unused this many days are deleted with their data. */
  get guestTtlDays() { return Number(process.env.GUEST_TTL_DAYS) || 90; },
  /** Migrate + seed on boot unless DB_MIGRATE_ON_START=false. */
  get migrateOnStart() { return process.env.DB_MIGRATE_ON_START !== "false"; },
  /** Drizzle SQL migrations. Docker copies them to /app/drizzle; dev runs from apps/api. */
  get migrationsDir() { return process.env.MIGRATIONS_DIR ?? path.resolve(process.cwd(), "../../packages/db/drizzle"); },
  /** Cron pattern for the price + BOT rate refresh; "off" disables it. */
  get refreshCron() { return process.env.REFRESH_CRON || "0 9,21 * * 1-5"; },
  /** see appTimezone (@thasset/shared); main.ts applies it to process.env.TZ at start */
  get timezone() { return appTimezone(process.env); },
};
