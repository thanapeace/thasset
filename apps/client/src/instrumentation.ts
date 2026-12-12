import { appTimezone } from "@thasset/shared";

/** Runs once when the server starts: dates on the server use the app's timezone (Vercel fixes TZ to UTC). */
export function register() {
  process.env.TZ = appTimezone(process.env);
}
