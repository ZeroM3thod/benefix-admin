/**
 * BENEFIX — local dev/preview API server.
 *
 * Serves the SAME API as the Cloudflare Pages Function (server/app.js), but
 * backed by a local SQLite database (node:sqlite, zero dependencies) instead
 * of D1. The Next dev server proxies /api/* here (see next.config.ts), so the
 * browser only ever talks to port 3000 — same origin, same cookies.
 *
 * OTP delivery runs in development mode: no WhatsApp/SMS gateway is wired —
 * the OTP is returned in the API response (devOtp) and the Sign In page
 * copies it to the clipboard automatically (lib/clipboard.ts).
 *
 * Usage: npm run api   (or started automatically by `npm run dev`)
 */

import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";
import { handleApi } from "../server/app.js";
import { sqliteDriver } from "../server/db.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const PORT = Number(process.env.DEV_API_PORT || 8787);

/* ---------------- database ---------------- */

const dataDir = join(ROOT, ".data");
mkdirSync(dataDir, { recursive: true });
const dbPath = process.env.DEV_DB_PATH || join(dataDir, "dev.db");
const sq = new DatabaseSync(dbPath);
sq.exec("PRAGMA journal_mode = WAL;");
/* Apply every migration file in order. Individual statements that are
   already applied (CREATE TABLE IF NOT EXISTS is fine, but ALTER TABLE
   and seed rows are not re-runnable) are skipped safely. */
for (const file of readdirSync(join(ROOT, "migrations")).sort()) {
  if (!file.endsWith(".sql")) continue;
  const sql = readFileSync(join(ROOT, "migrations", file), "utf8");
  for (const stmt of sql.split(/;\s*\n/)) {
    const cleaned = stmt
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n")
      .trim();
    if (!cleaned) continue;
    try {
      sq.exec(cleaned.endsWith(";") ? cleaned : cleaned + ";");
    } catch (err) {
      const msg = String(err?.message ?? "");
      if (/already exists|duplicate column|UNIQUE constraint/i.test(msg)) continue;
      throw err;
    }
  }
}
console.log(`[api] SQLite ready: ${dbPath}`);

const db = sqliteDriver(sq);

/* ---------------- config ---------------- */

const cfg = {
  sessionSecret: process.env.SESSION_SECRET || "benefix-dev-secret-do-not-use-in-production",
  pbkdf2Iterations: 100000,
  secure: false, // http://localhost — no Secure cookie flag
  adminEmail: process.env.ADMIN_EMAIL || "administrator@login.com",
  adminPassword: process.env.ADMIN_PASSWORD || "SRSBSJ#2026",
  userSiteUrl: process.env.USER_SITE_URL || "http://localhost:3000",
  adminSiteUrl: process.env.ADMIN_SITE_URL || "http://localhost:3001",
};

/* ---------------- server ---------------- */

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  try {
    const proto = "http";
    const host = req.headers.host || `127.0.0.1:${PORT}`;
    const url = `${proto}://${host}${req.url}`;

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (typeof v === "string") headers.set(k, v);
    }

    let bodyText;
    if (req.method === "POST" || req.method === "PUT" || req.method === "PATCH") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      bodyText = Buffer.concat(chunks).toString("utf8");
    }

    const request = new Request(url, {
      method: req.method,
      headers,
      body: bodyText !== undefined ? bodyText : undefined,
    });

    const ip =
      (req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
      req.socket.remoteAddress ||
      "dev";

    const response = await handleApi(request, { db, cfg, ip });

    const outHeaders = {};
    response.headers.forEach((v, k) => {
      outHeaders[k] = v;
    });
    res.writeHead(response.status, outHeaders);
    const buf = Buffer.from(await response.arrayBuffer());
    res.end(buf);
    console.log(
      `[api] ${req.method} ${req.url} -> ${response.status} (${Date.now() - started}ms)`
    );
  } catch (err) {
    console.error("[api] request crashed:", err);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json" });
    }
    res.end(JSON.stringify({ ok: false, error: "internal", message: "Server error." }));
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[api] BENEFIX dev API listening on http://127.0.0.1:${PORT}`);
});
