import type { NextConfig } from "next";

/* Static export for Cloudflare Pages: `next build` produces a fully static
   `out/` directory. The panel talks to the SAME Pages Function backend
   (functions/api/[[route]].js + server/*.js) bound to the same D1 database
   as the user website. In dev, /api/* proxies to the local dev API server. */
const nextConfig: NextConfig = {
  output: "export",
  ...(process.env.NODE_ENV === "development"
    ? {
        rewrites: async () => [
          {
            source: "/api/:path*",
            destination: "http://127.0.0.1:8787/api/:path*",
          },
        ],
      }
    : {}),
};

export default nextConfig;
