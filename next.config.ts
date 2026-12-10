import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is behind a login and reads cookies, so prerendering buys nothing here.
  cacheComponents: false,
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
