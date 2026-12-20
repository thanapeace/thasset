import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * The client never touches the database: every read/write goes through @thasset/api
 * (server components + server actions, see src/libs/api.ts). API_BASE_URL is read at runtime.
 */
const config: NextConfig = {
  // standalone for the Docker image; Vercel builds its own output
  output: process.env.VERCEL ? undefined : "standalone",
  outputFileTracingRoot: root,
  transpilePackages: ["@thasset/core", "@thasset/shared"],
  // 4mb: backup files restored from Settings (Vercel caps a request at 4.5 MB)
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  poweredByHeader: false,
  // the dev-only Next.js badge: top-right, clear of the sidebar footer (never shown in production)
  devIndicators: { position: "top-right" },
  // pages that moved; keep old links and bookmarks working (query kept)
  async redirects() {
    return [
      { source: "/rates", destination: "/deposit-rates", permanent: true },
      { source: "/cards", destination: "/credit-cards", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // browsers only honour HSTS over HTTPS, so this is harmless on plain-HTTP localhost
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default config;
