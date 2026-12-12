# syntax=docker/dockerfile:1.7
# thasset API (@thasset/api) — built from the repo root:
#   docker build -f apps/api/Dockerfile -t thasset-api .
FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable
WORKDIR /app

# --- prune the workspace to what @thasset/api needs ---
FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.11.14 prune @thasset/api --docker

# --- install, bundle (webpack), and isolate production deps ---
FROM base AS builder
COPY --from=pruner /app/out/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts --store-dir=/pnpm/store
COPY --from=pruner /app/out/full/ .
# turbo prune keeps only workspace packages; the shared root tsconfig comes along separately
COPY --from=pruner /app/tsconfig.base.json ./
RUN pnpm turbo run build --filter=@thasset/api
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm --filter=@thasset/api deploy --prod --legacy --ignore-scripts --store-dir=/pnpm/store /prod/api

# --- runtime ---
FROM node:22-alpine AS runner
RUN apk add --no-cache tzdata && addgroup -S app && adduser -S app -G app
WORKDIR /app
ENV NODE_ENV=production TZ=Asia/Bangkok PORT=3130 \
    DB_MIGRATE_ON_START=true MIGRATIONS_DIR=/app/drizzle
COPY --from=builder --chown=app:app /prod/api/node_modules ./node_modules
COPY --from=builder --chown=app:app /prod/api/package.json ./package.json
COPY --from=builder --chown=app:app /app/apps/api/dist ./dist
COPY --from=builder --chown=app:app /app/packages/db/drizzle ./drizzle
USER app
EXPOSE 3130
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health" || exit 1
CMD ["node", "dist/main.js"]
