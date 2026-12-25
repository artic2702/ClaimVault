import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A new version makes the service worker drop the pages it saved.
  env: { APP_VERSION: Date.now().toString(36) },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    resolveAlias: {
      // The bill reader's libraries can also run in Node, and ask for these.
      fs: { browser: "./src/workers/empty.ts" },
      path: { browser: "./src/workers/empty.ts" },
      crypto: { browser: "./src/workers/empty.ts" },
      // Named in a worker of the library that we don't use.
      "ort.bundle.min.mjs": "./src/workers/empty.ts",
      // Without the parts for graphics cards, which are twice as large.
      "onnxruntime-web": "onnxruntime-web/wasm",
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
