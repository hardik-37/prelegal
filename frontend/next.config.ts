import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Build a static site into out/, which the FastAPI backend serves.
  // Cache Components and Partial Prefetching are not supported with static exports.
  output: "export",
  // Emit login/index.html (not login.html) so a plain static file server resolves /login/.
  trailingSlash: true,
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
