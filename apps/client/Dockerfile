# syntax=docker/dockerfile:1.7
# thasset web client (@thasset/client, Next.js standalone) — built from the repo root:
#   docker build -f apps/client/Dockerfile -t thasset-client .
FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && apk add --no-cache libc6-compat
WORKDIR /app

# --- prune the workspace to what @thasset/client needs ---
FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.11.14 prune @thasset/client --docker

# --- install and build the standalone Next.js output ---
FROM base AS builder
COPY --from=pruner /app/out/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts --store-dir=/pnpm/store
COPY --from=pruner /app/out/full/ .
# turbo prune keeps only workspace packages; the shared root tsconfig comes along separately
COPY --from=pruner /app/tsconfig.base.json ./
RUN pnpm turbo run build --filter=@thasset/client && mkdir -p apps/client/public

# --- runtime ---
FROM node:22-alpine AS runner
RUN apk add --no-cache tzdata && addgroup -S app && adduser -S app -G app
WORKDIR /app
# API_BASE_URL is read at request time (server components + server actions -> API).
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 TZ=Asia/Bangkok \
    PORT=3100 HOSTNAME=0.0.0.0 API_BASE_URL=http://api:3130
COPY --from=builder --chown=app:app /app/apps/client/.next/standalone ./
COPY --from=builder --chown=app:app /app/apps/client/.next/static ./apps/client/.next/static
COPY --from=builder --chown=app:app /app/apps/client/public ./apps/client/public
USER app
EXPOSE 3100
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" || exit 1
CMD ["node", "apps/client/server.js"]
