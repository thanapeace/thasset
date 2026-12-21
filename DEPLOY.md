# Deploy for free: Vercel (website + API) + Neon (database)

```
browser ──> Vercel project
              ├─ client  (apps/client, Next.js)  public: every path
              └─ api     (apps/api, NestJS)      internal: only the client reaches it (binding API_BASE_URL)
                    └──> Neon Postgres
```

`vercel.json` at the repo root defines both services, the routing and the scheduled jobs.
Vercel Services is in beta; free-plan limits change, so check Vercel's and Neon's current pages.

## 1. Database: Neon

1. In Vercel: **Storage → Marketplace → Neon** (or create a project at neon.tech), region Singapore.
2. Use the **direct** connection string, not the `-pooler` one: the API keeps its own connection pool and
   uses prepared statements. It ends in `?sslmode=require`.

The API creates the tables (migrations + seed) the first time it starts; nothing to run by hand.

## 2. Vercel project

1. **Add New → Project**, import this GitHub repo.
2. **Root Directory: leave empty** (the repo root). Vercel reads `vercel.json` and builds `apps/client` as
   Next.js and `apps/api` as NestJS. Keep the default install command: the pnpm workspace is installed once
   from the root.
3. **Environment variables** (shared by both services):

   | Name                   | Value                                                     |
   | ---------------------- | --------------------------------------------------------- |
   | `DATABASE_URL`         | the Neon direct connection string                          |
   | `ADMIN_ONLY_LOGIN`     | `true` (no sign-up; only the admin signs in, at `/login`)  |
   | `APP_PASSWORD`         | the admin's password (user name `admin`)                   |
   | `GUEST_TTL_DAYS`       | `30` (guest data is deleted after this many idle days)     |
   | `SESSION_SECRET`       | a random value, e.g. `openssl rand -hex 32`                |
   | `CLIENT_SHARED_SECRET` | another random value                                      |
   | `CRON_SECRET`          | another random value                                      |

   Don't add `TZ`: Vercel reserves it (and runs in UTC). The app uses Bangkok time by itself; to change it,
   set `APP_TIMEZONE` instead (for example `Asia/Bangkok`).

   Visitors use the app as guests. For no accounts at all, use `GUEST_ONLY=true` instead of the two
   admin rows. Optional: `SEC_API_KEY`, `BOT_API_TOKEN`, `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

   **Don't** copy these from your local `.env`:
   - `API_BASE_URL`: the `client → api` binding injects it; a copied `localhost` value breaks the site
   - `TZ`: reserved by Vercel (use `APP_TIMEZONE` if you need another timezone)
   - `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB`, `WEB_PORT`, `API_PORT`: Docker only
   - your local `DATABASE_URL`: use the Neon one
4. Deploy and open the project URL. The API starts on demand, so the first request after a quiet spell is
   slower.

Before deploying you can run both services locally with `vercel dev` from the repo root (it injects the
binding).

## Scheduled jobs

There's no long-lived process on Vercel, so the API's built-in timers are off there. Instead Vercel Cron calls
`/api/cron/<job>` on the client (Vercel adds `Authorization: Bearer $CRON_SECRET`), which forwards to the
API's internal `POST /v1/cron/<job>`. Each job is its own request, within the 5-minute function limit.

| Job       | Bangkok time        | What it does                            |
| --------- | ------------------- | --------------------------------------- |
| `prices`  | 21:00 daily         | holdings' latest prices / NAVs          |
| `fx`      | 18:45 Mon–Fri       | BOT exchange rates                      |
| `funds`   | 04:45 daily         | SEC Thailand fund list (about 1.5 min)  |
| `symbols` | 04:15 daily         | US stock / ETF list for ticker search   |
| `cleanup` | 03:30 daily         | delete guests idle for `GUEST_TTL_DAYS` |
| `recurring` | 00:05 daily       | post monthly income, expenses and transfers that are due |

On the free plan a scheduled job runs at most once a day and may start up to an hour late. Prices can
always be refreshed from inside the app.

## Why the secrets

- `CLIENT_SHARED_SECRET`: every request reaches the API from Vercel's servers, so without it the API's
  per-address limits (for example 20 new guests per hour) would apply to all visitors together. With it, the
  client passes each visitor's address and the API trusts it only when the secret matches.
- `CRON_SECRET`: only Vercel Cron (and you) can start the jobs.
