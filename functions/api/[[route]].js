/**
 * BENEFIX — Cloudflare Pages Function (production backend).
 *
 * Route: /api/*  →  functions/api/[[route]].js
 * Database: Cloudflare D1, bound as `DB` in wrangler.toml.
 *
 * Required Pages environment variables:
 *   SESSION_SECRET      long random string (required)
 *   ADMIN_EMAIL         admin panel login email (default: administrator@login.com)
 *   ADMIN_PASSWORD      admin panel login password (default dev value: SRSBSJ#2026 —
 *                       set a strong secret before going live!)
 * Optional:
 *   PBKDF2_ITERATIONS   default 100000 (lower to ~10000 on the Workers
 *                       Free plan if you ever hit CPU-limit errors)
 *
 * OTP delivery is in DEVELOPMENT MODE: no WhatsApp/SMS gateway is wired —
 * the code is returned to the client (devOtp) and the Sign In page copies
 * it to the clipboard automatically. Wire a real provider in
 * server/logic.js (handleOtpSend) before going live.
 */

import { handleApi } from "../../server/app.js";
import { d1Driver } from "../../server/db.js";

export const onRequest = async (context) => {
  const { request, env } = context;

  if (!env.DB) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: "db_missing",
        message: "D1 database binding `DB` is missing. Check wrangler.toml.",
      }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        },
      }
    );
  }

  const cfg = {
    sessionSecret: env.SESSION_SECRET || "insecure-dev-secret-set-SESSION_SECRET",
    pbkdf2Iterations: clampIterations(env.PBKDF2_ITERATIONS),
    secure: true, // Cloudflare Pages always serves over HTTPS
    adminEmail: env.ADMIN_EMAIL || "administrator@login.com",
    adminPassword: env.ADMIN_PASSWORD || "SRSBSJ#2026",
    userSiteUrl: env.USER_SITE_URL || "http://localhost:3000",
    adminSiteUrl: env.ADMIN_SITE_URL || "http://localhost:3001",
  };

  const ip =
    request.headers.get("CF-Connecting-IP") ||
    (request.headers.get("X-Forwarded-For") || "").split(",")[0].trim() ||
    request.headers.get("X-Real-IP") ||
    "unknown";

  const db = d1Driver(env.DB);
  return handleApi(request, { db, cfg, ip });
};

function clampIterations(value) {
  const n = parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(n) || n < 1000) return 100000;
  return Math.min(n, 500000);
}
