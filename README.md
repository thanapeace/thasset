# thasset

Personal finance for Thailand — income & expenses, Thai bank accounts, credit cards,
loans/installments, investments (Google Finance + SEC fund NAV), deposit rates and a
retirement plan. Runs locally in Docker with Postgres.

## Run

```bash
pnpm docker:up                # or: docker compose up -d --build
open http://localhost:3100    # first visit: create your password
```

Nothing to configure. On first start the API migrates + seeds the database and generates its session
secret; the first visit asks you to set the login password; fund-NAV and deposit-rate keys are pasted in
**Settings → เชื่อมต่อแหล่งข้อมูล**. `.env` is optional: every variable in `.env.example` is an override.

| Service  | Image          | What it does                                                                                                                                                                     |
| -------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `db`     | postgres:17    | data in the `pgdata` volume, port 5432 bound to localhost only                                                                                                                   |
| `api`    | `thasset-api`    | NestJS REST API on `127.0.0.1:3130` — owns the DB, applies Drizzle migrations + seed on boot, login, and refreshes prices/FX/BOT rates on `REFRESH_CRON` (default 09:00 + 21:00 Mon–Fri) |
| `client` | `thasset-client` | Next.js UI on `:3100`; talks to the API over the compose network (`API_BASE_URL`), never to the DB                                                                               |

API: routes under `/v1` (Bearer token from `POST /v1/auth/login`; `POST /v1/auth/setup` creates the first password), `GET /health`,
interactive docs at <http://localhost:3130/swagger>. Responses are `{ data, message, statusCode, timestamp }`.
Each app has its own Dockerfile (`apps/api/Dockerfile`, `apps/client/Dockerfile`), built from the repo root with `turbo prune`.

Backup: Settings → "สำรองและนำเข้าข้อมูล" (download a JSON backup, or import one to replace the account's data), or `docker compose exec db pg_dump -U thasset thasset > backup.sql`.

## Deploy

Free hosting on Vercel (website + API as one project) with a Neon database: see [DEPLOY.md](DEPLOY.md).

## Data sources

| Source                   | Used for                                                             | Setup                                                                                                                                                                                                                                                                                         |
| ------------------------ | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google Finance           | Thai/foreign stocks, ETFs, FX (`PTT:BKK`, `VOO:NYSEARCA`, `USD-THB`) | none. **No official API**: the quote is read from the page's embedded data (`packages/market/src/google.ts`). It can break when Google changes the page; the app then keeps the last stored price. Personal use only — a product you sell needs a licensed feed.                              |
| SEC Thailand Open API v2 | Thai mutual fund search + daily NAV                                  | free subscription at <https://api-portal.sec.or.th> (a key is required). Paste the primary key (and optionally the secondary, used only if the primary is rejected) in Settings, or set `SEC_API_KEY` / `SEC_API_KEY_SECONDARY` |
| Bank of Thailand API     | exchange rates (daily average, every currency)                       | token at <https://portal.api.bot.or.th> (Exchange Rates plan) → paste in Settings, or `BOT_API_TOKEN` (`BOT_FX_TOKEN` if the plan is on another portal app). |
| BOT deposit comparison (Excel) | deposit rates per bank and product                            | download "เปรียบเทียบผลิตภัณฑ์เงินฝาก" from app.bot.or.th and import it on the deposit-rates page (admin). This is the only source of deposit rates. |
| Manual                   | anything                                                             | every rate and price can be added/edited in the UI                                                                                                                                                                                                                                            |

Starter rates (139 rows) come from the retirement spreadsheet: Kapook 19 Nov 2569, BOT, MoneyBuffalo Feb 2569. Check with the bank before depositing.

## Monorepo

```
apps/api         NestJS 11 REST API (webpack bundle): one module per domain (accounts, cards, loans,
                 transactions, holdings, rates, retirement, settings, institutions, categories, export,
                 auth, health, cron); validation + Thai error messages live here
apps/client      Next.js 15 UI (App Router, Tailwind v4). Thin routes in app/ → containers/<domain>/<Name>,
                 components/<Name>/index.tsx, server actions in app/api/<domain>/actions/,
                 API client in libs/api.ts, routes in constants/path.ts, endpoints in constants/api.ts
packages/shared  JSON wire types shared by api and client
packages/core    finance math: loans (PMT/flat), deposits, card cycles, retirement projection  (vitest)
packages/db      Drizzle schema, migrations, seed (used by the API only)
packages/market  Google Finance / SEC / BOT clients  (vitest)
packages/jobs    price/rate refresh jobs (run by the API's buttons and cron)
```

Backend in Docker, client by hand: `pnpm docker:api` (db + api; the refresh cron runs inside the API) then
`pnpm dev:client` — the client defaults to `API_BASE_URL=http://localhost:3130`.

Local dev without Docker for the apps: `docker compose up -d db && pnpm dev`
(API on :3130 migrates on start, client on :3100; or `pnpm dev:api` / `pnpm dev:client`). No `.env` needed; the API reads the root `.env` if present.
Checks: `pnpm test` · `pnpm check-types`. After changing `packages/db/src/schema.ts`: `pnpm db:generate`.

## Notes

- Accounts: a first visit silently creates a guest account (the browser holds its only key, in an httpOnly cookie).
  Registering (username + password, scrypt-hashed) keeps the guest's data and works from any device. Every row is
  owned by a user; deleting an account deletes all of it. Guests idle for `GUEST_TTL_DAYS` (90) are removed nightly.
- The first registered user is the admin: manages the server-wide SEC/BOT keys and the shared bank/rate list.
  `APP_PASSWORD` (optional) sets the password of user `admin` — data from before accounts existed belongs to it.
- Sign in with Google (optional): the admin enters an OAuth client ID/secret in Settings (or `GOOGLE_CLIENT_ID` /
  `GOOGLE_CLIENT_SECRET`) and registers the redirect URI Settings shows. Authorization code flow with state, nonce and
  PKCE; accounts are matched on Google's id, never on email. A guest who signs in with Google keeps their data.
- Security: login/register/guest endpoints are rate-limited per IP, password change signs out other devices,
  cookies are Secure automatically over HTTPS, and the client sends standard security headers.
- Keys saved in Settings are stored in the database (`app_settings`); the UI only ever shows their last 4 characters.
- Account balance = opening balance + income − expense − transfers out + transfers in − card payments.
  Card balance = opening + charges − refunds − payments. Card spending counts as expense when charged.
- DCA: a holding with a debit account posts each round daily (with the standing transfers): the money leaves the
  account as a transfer, and the holding's cost and estimated units (at the last known price) go up.
- Tax-free recurring deposits can't roll over until retirement; the deposit math caps rounds at the months left.
- Not investment advice; the projection ignores taxes and volatility.
