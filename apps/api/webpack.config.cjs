/**
 * The @thasset/* workspace packages ship TypeScript source, so they are always bundled into
 * dist/main.js. Every other bare import (Nest, drizzle-orm, postgres, …) stays a runtime require()
 * from node_modules — except on Vercel, where the function ships without the pnpm node_modules, so
 * everything is bundled and main.js runs on its own.
 */
const path = require("node:path");

const onVercel = Boolean(process.env.VERCEL);

/** Optional modules Nest and its libraries require only if installed; leave them out when they aren't. */
const OPTIONAL = new Set([
  "@nestjs/microservices",
  "@nestjs/microservices/microservices-module",
  "@nestjs/websockets",
  "@nestjs/websockets/socket-module",
  "@nestjs/platform-socket.io",
  "@fastify/static",
  "class-transformer",
  "class-transformer/storage",
  "class-validator",
]);

function installed(request) {
  try {
    require.resolve(request, { paths: [__dirname] });
    return true;
  } catch {
    return false;
  }
}

module.exports = (options, webpack) => ({
  ...options,
  externals: onVercel
    ? []
    : [
        ({ request }, callback) => {
          if (!request || request.startsWith(".") || request.startsWith("@/") || request.startsWith("@thasset/") || path.isAbsolute(request)) {
            return callback();
          }
          return callback(null, `commonjs ${request}`);
        },
      ],
  module: {
    ...options.module,
    // SQL migrations bundled as text (see bundled-migrations.ts)
    rules: [...(options.module?.rules ?? []), { test: /\.sql$/, type: "asset/source" }],
  },
  plugins: [
    ...(options.plugins ?? []),
    ...(onVercel ? [new webpack.IgnorePlugin({ checkResource: (resource) => OPTIONAL.has(resource) && !installed(resource) })] : []),
  ],
});
