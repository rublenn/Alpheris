import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  env: {
    // Netlify sets CONTEXT during the build. Branch (preview) builds also show hidden products.
    SHOW_HIDDEN_PRODUCTS: process.env.CONTEXT === "branch-deploy" ? "1" : "",
  },
  partialPrefetching: true,
  // Development only: lets the site load fully when previewed through a
  // temporary Cloudflare tunnel link (used to share the local preview).
  allowedDevOrigins: ["*.trycloudflare.com"],
  turbopack: {
    // Keep this app self-contained (it lives inside a folder with another project).
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
