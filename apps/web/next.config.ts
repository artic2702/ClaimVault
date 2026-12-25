import type { NextConfig } from "next";

const { VERCEL, API_URL, PROXY_SECRET } = process.env;

// Without these the site would build, and then fail for every visitor.
if (VERCEL && !(API_URL && PROXY_SECRET)) {
  throw new Error("Set API_URL and PROXY_SECRET in the Vercel project.");
}

const nextConfig: NextConfig = {
  // A new version makes the service worker drop the pages it saved.
  env: {
    APP_VERSION: Date.now().toString(36),
    // Online, src/proxy.ts passes /api on to the API.
    ...(API_URL && { NEXT_PUBLIC_API_URL: "/api" }),
  },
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
