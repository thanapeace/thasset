import { appTimezone } from "@thasset/shared";

// Imported first by main.ts: every Date in the API (and the DB session, see @thasset/db) uses the app's timezone,
// also on Vercel where TZ can't be set and defaults to UTC.
process.env.TZ = appTimezone(process.env);
