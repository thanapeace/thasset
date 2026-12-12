/**
 * The @thasset/* workspace packages ship TypeScript source, so they are bundled into
 * dist/main.js. Every other bare import (Nest, drizzle-orm, postgres, …) stays a
 * runtime require() from node_modules.
 */
const path = require("node:path");

module.exports = (options) => ({
  ...options,
  externals: [
    ({ request }, callback) => {
      if (!request || request.startsWith(".") || request.startsWith("@/") || request.startsWith("@thasset/") || path.isAbsolute(request)) {
        return callback();
      }
      return callback(null, `commonjs ${request}`);
    },
  ],
});
