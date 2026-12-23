import type { NextConfig } from "next";

// Static export for Firebase Hosting (see docs/DECISIONS.md D-001).
// cacheComponents / partialPrefetching are intentionally not enabled: they are
// not supported together with `output: "export"`.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
