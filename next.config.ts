import type { NextConfig } from "next";

/* Static export for Cloudflare Pages: `next build` produces a fully static
   `out/` directory (HTML/CSS/JS + self-hosted fonts + logo). The panel is a
   client-side SPA (localStorage state), so no Node server is needed. */
const nextConfig: NextConfig = {
  output: "export",
};

export default nextConfig;
