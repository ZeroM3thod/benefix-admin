/**
 * BENEFIX — API endpoint logic (shared by Cloudflare Pages Functions
 * and the local dev/preview API server).
 *
 * Every handler is an async function taking:
 *   { db, cfg, ip, body, url, session }
 * and returning a Response (see json()/fail() below).
 */

import {
  hashPassword,
  verifyPassword,
  sha256Hex,
  randomHex,
  randomOtp,
  randomAccountId,
  randomTxnId,
  randomOrderId,
  signResetToken,
  verifyResetToken,
  timingSafeEqual,
} from "./crypto.js";

/* ------------------------------------------------------------------ */
/* Limits & constants                                                  */
/* ------------------------------------------------------------------ */

export const LIMITS = {
  // OTP (user requirement: max 5 sends per hour per number)
  otpPerPhonePerHour: 5,
  otpPerIpPerHour: 15,
  otpCooldownMs: 60 * 1000, // min gap between two sends to the same number
  otpTtlMs: 5 * 60 * 1000,
  otpMaxVerifyAttempts: 5,

  // signup
  signupPerIpPerHour: 10,
  signupPerPhonePerHour: 3,

  // signin (counted on failures only)
  signinFailPerPhonePer15Min: 5,
  signinFailPerIpPerHour: 30,

  // misc
  referralCheckPerIpPerHour: 60,
  transferPerUserPerHour: 30,
  avatarPerUserPerHour: 10,
  resetPerIpPerHour: 10,
  verifyPerIpPerHour: 30,
  fdLockPerUserPerHour: 20,
  withdrawPerUserPerHour: 5,
  salaryApplyPerUserPerHour: 10,
  walletMaxPerUser: 6,

  sessionTtlMs: 30 * 24 * 60 * 60 * 1000, // 30 days
  adminSessionTtlMs: 7 * 24 * 60 * 60 * 1000, // 7 days
  resetTokenTtlMs: 10 * 60 * 1000, // 10 minutes
};

const AVATAR_MAX_CHARS = 400_000; // ~300 KB image as data URL (client downscales first)
const POPUP_IMAGE_MAX_CHARS = 400_000; // package confirmation popup photo cap
const COOKIE_NAME = "sv_session";
const ADMIN_COOKIE_NAME = "sv_admin_session";
const ADMIN_EMAIL_DEFAULT = "administrator@login.com";
const ADMIN_PASSWORD_DEFAULT = "SRSBSJ#2026"; // dev default — set ADMIN_PASSWORD secret in production
export const HOUR = 60 * 60 * 1000;
const M15 = 15 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

export function ok(data = {}, headers = {}) {
  return json({ ok: true, ...data }, 200, headers);
}

export function fail(status, code, message, extra = {}) {
  return json({ ok: false, error: code, message, ...extra }, status);
}

/** Fixed-window rate limiter backed by the rate_limits table. */
export async function hitRate(db, key, max, windowMs) {
  const now = Date.now();
  const row = await db.get(
    "SELECT window_start, count FROM rate_limits WHERE key = ?",
    key
  );
  if (!row || now - Number(row.window_start) >= windowMs) {
    await db.run(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = 1`,
      key,
      now
    );
    return { allowed: true, retryAfterSec: 0 };
  }
  if (Number(row.count) >= max) {
    return {
      allowed: false,
      retryAfterSec: Math.max(
        1,
        Math.ceil((Number(row.window_start) + windowMs - now) / 1000)
      ),
    };
  }
  await db.run("UPDATE rate_limits SET count = count + 1 WHERE key = ?", key);
  return { allowed: true, retryAfterSec: 0 };
}

/** Read a counter without incrementing (used for pre-checks like sign-in lockout). */
async function peekRate(db, key, windowMs) {
  const now = Date.now();
  const row = await db.get(
    "SELECT window_start, count FROM rate_limits WHERE key = ?",
    key
  );
  if (!row || now - Number(row.window_start) >= windowMs) return 0;
  return Number(row.count);
}

async function clearRate(db, key) {
  await db.run("DELETE FROM rate_limits WHERE key = ?", key);
}

/** Normalize a BD mobile number to 01XXXXXXXXX. Returns null when invalid. */
export function normalizePhone(input) {
  let digits = String(input ?? "").replace(/\D/g, "");
  if (digits.startsWith("880")) digits = "0" + digits.slice(3);
  else if (digits.startsWith("0")) digits = digits;
  else if (digits.length === 10 && digits.startsWith("1")) digits = "0" + digits;
  if (!/^01[3-9]\d{8}$/.test(digits)) return null;
  return digits;
}

/** 01712345678 -> "+880 1712-345678" (display format used by the design). */
export function formatPhoneDisplay(phone) {
  const p = String(phone ?? "");
  if (!/^01\d{9}$/.test(p)) return "+880 " + p;
  return `+880 ${p.slice(0, 4)}-${p.slice(4)}`;
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return out;
}

export function sessionCookie(token, secure, maxAgeSec) {
  const flags = [
    `${COOKIE_NAME}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure) flags.push("Secure");
  return flags.join("; ");
}

function clearCookie(secure) {
  const flags = [`${COOKIE_NAME}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (secure) flags.push("Secure");
  return flags.join("; ");
}

/** Resolve the signed-in user (or null) from the session cookie. */
async function getSessionUser(db, cfg, request) {
  const cookies = parseCookies(request.headers.get("cookie"));
  const token = cookies[COOKIE_NAME];
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db.get(
    `SELECT u.*, s.token_hash AS s_token_hash, s.expires_at AS s_expires_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
    tokenHash
  );
  if (!row) return null;
  if (Number(row.s_expires_at) < Date.now()) {
    await db.run("DELETE FROM sessions WHERE token_hash = ?", tokenHash);
    return null;
  }
  delete row.s_token_hash;
  delete row.s_expires_at;
  return row;
}

export function publicUser(user) {
  return {
    accountId: user.account_id,
    name: user.name,
    phone: user.phone,
    avatar: user.avatar || null,
    createdAt: user.created_at,
    wallets: {
      main: Number(user.main_balance) || 0,
      fd: Number(user.fd_balance) || 0,
      ref: Number(user.ref_balance) || 0,
    },
  };
}

async function totalsFor(db, userId) {
  const deposit = await db.get(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM transactions
     WHERE user_id = ? AND type = 'top_up' AND status = 'completed'`,
    userId
  );
  const withdraw = await db.get(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM transactions
     WHERE user_id = ? AND type = 'withdrawal' AND status = 'completed'`,
    userId
  );
  return {
    deposit: Number(deposit?.total ?? 0),
    withdraw: Number(withdraw?.total ?? 0),
  };
}

/** Validate + consume (or just check) the latest OTP for phone+purpose. */
async function checkOtp(db, cfg, phone, purpose, code, { consume }) {
  const row = await db.get(
    `SELECT * FROM otps WHERE phone = ? AND purpose = ?
     ORDER BY id DESC LIMIT 1`,
    phone,
    purpose
  );
  if (!row) return { error: "otp_required" };
  if (Number(row.expires_at) < Date.now()) return { error: "otp_expired" };
  if (Number(row.attempts) >= LIMITS.otpMaxVerifyAttempts) {
    return { error: "otp_attempts" };
  }
  const codeHash = await sha256Hex(String(code ?? ""), cfg.sessionSecret);
  if (!timingSafeEqual(codeHash, String(row.code_hash))) {
    await db.run("UPDATE otps SET attempts = attempts + 1 WHERE id = ?", row.id);
    return { error: "otp_wrong" };
  }
  if (consume) await db.run("DELETE FROM otps WHERE id = ?", row.id);
  return {};
}

/* ------------------------------------------------------------------ */
/* Handlers                                                            */
/* ------------------------------------------------------------------ */

/** GET /api/health */
export async function handleHealth() {
  return ok({ service: "benefix-api" });
}

/**
 * POST /api/otp/send  { phone, purpose: 'signup' | 'reset' }
 * Rate limits: 5/hour/phone, 60s cooldown/phone, 15/hour/ip.
 */
export async function handleOtpSend({ db, cfg, ip, body }) {
  const phone = normalizePhone(body?.phone);
  const purpose = body?.purpose;
  if (!phone) return fail(400, "phone_invalid", "Enter a valid mobile number.");
  if (purpose !== "signup" && purpose !== "reset") {
    return fail(400, "purpose_invalid", "Invalid OTP purpose.");
  }

  const existing = await db.get("SELECT id FROM users WHERE phone = ?", phone);
  if (purpose === "signup" && existing) {
    return fail(400, "phone_taken", "This mobile number is already registered.");
  }
  if (purpose === "reset" && !existing) {
    return fail(404, "phone_not_found", "No account found with this mobile number.");
  }

  const cooldown = await hitRate(db, `otp_c:${phone}`, 1, LIMITS.otpCooldownMs);
  if (!cooldown.allowed) {
    return fail(429, "otp_cooldown",
      "Please wait before requesting another OTP.",
      { retryAfterSec: cooldown.retryAfterSec });
  }
  const perPhone = await hitRate(db, `otp_h:${phone}`, LIMITS.otpPerPhonePerHour, HOUR);
  if (!perPhone.allowed) {
    return fail(429, "otp_rate_limited",
      "OTP limit reached (5 per hour). Please try again later.",
      { retryAfterSec: perPhone.retryAfterSec });
  }
  const perIp = await hitRate(db, `otp_i:${ip}`, LIMITS.otpPerIpPerHour, HOUR);
  if (!perIp.allowed) {
    return fail(429, "otp_rate_limited",
      "Too many OTP requests from this network. Please try again later.",
      { retryAfterSec: perIp.retryAfterSec });
  }

  const code = randomOtp();
  const codeHash = await sha256Hex(code, cfg.sessionSecret);
  const now = Date.now();
  await db.batch([
    { sql: "DELETE FROM otps WHERE phone = ? AND purpose = ?", params: [phone, purpose] },
    {
      sql: `INSERT INTO otps (phone, purpose, code_hash, attempts, expires_at, created_at)
            VALUES (?, ?, ?, 0, ?, ?)`,
      params: [phone, purpose, codeHash, now + LIMITS.otpTtlMs, now],
    },
  ]);

  /* OTP delivery — development mode. No WhatsApp/SMS gateway is wired:
     the freshly generated code is echoed back to the client (devOtp) and
     the Sign In page copies it straight to the clipboard (lib/clipboard.ts).
     Wire a real provider here before going live. */
  console.log(`[otp] code for ${phone} (${purpose}): ${code}`);
  return ok({
    expiresInSec: LIMITS.otpTtlMs / 1000,
    cooldownSec: 60,
    devOtp: code,
  });
}

/**
 * POST /api/otp/verify  { phone, purpose, code }
 * Checks the code without consuming it (the signup submit consumes it).
 */
export async function handleOtpVerify({ db, cfg, ip, body }) {
  const phone = normalizePhone(body?.phone);
  const purpose = body?.purpose;
  const code = String(body?.code ?? "");
  if (!phone || (purpose !== "signup" && purpose !== "reset") || !/^\d{6}$/.test(code)) {
    return fail(400, "otp_invalid", "Enter the 6-digit code.");
  }
  const rl = await hitRate(db, `verify_i:${ip}`, LIMITS.verifyPerIpPerHour, HOUR);
  if (!rl.allowed) {
    return fail(429, "rate_limited", "Too many attempts. Please try again later.",
      { retryAfterSec: rl.retryAfterSec });
  }
  const res = await checkOtp(db, cfg, phone, purpose, code, { consume: false });
  if (res.error) return fail(400, res.error, verifyMessage(res.error));
  return ok();
}

function verifyMessage(code) {
  switch (code) {
    case "otp_required": return "Please request an OTP first.";
    case "otp_expired": return "This code has expired. Please request a new one.";
    case "otp_attempts": return "Too many wrong attempts. Please request a new OTP.";
    default: return "Wrong code. Please try again.";
  }
}

/**
 * POST /api/auth/signup
 * { name, phone, otp, password, confirmPassword, referral }
 *
 * Referral rules (per requirement):
 *   - The very first account on the platform must use the code FIRSTUSER.
 *   - Afterwards FIRSTUSER is invalid; the code must be an existing user's
 *     8-digit account ID (which is the referral code we show on /invite-link).
 */
export async function handleSignup({ db, cfg, ip, body }) {
  const name = String(body?.name ?? "").trim();
  const phone = normalizePhone(body?.phone);
  const otp = String(body?.otp ?? "");
  const password = String(body?.password ?? "");
  const confirmPassword = String(body?.confirmPassword ?? "");
  const referral = String(body?.referral ?? "").trim().toUpperCase();

  if (name.length < 2 || name.length > 60) {
    return fail(400, "name_invalid", "Please enter your full name.");
  }
  if (!phone) return fail(400, "phone_invalid", "Enter a valid mobile number.");
  if (!/^\d{6}$/.test(otp)) return fail(400, "otp_invalid", "Enter the 6-digit code.");
  if (password.length < 6 || password.length > 72) {
    return fail(400, "password_weak", "Password must be at least 6 characters.");
  }
  if (password !== confirmPassword) {
    return fail(400, "password_mismatch", "Passwords do not match.");
  }
  if (!referral) {
    return fail(400, "referral_required", "A valid referral code is required.");
  }

  const rlIp = await hitRate(db, `signup_i:${ip}`, LIMITS.signupPerIpPerHour, HOUR);
  if (!rlIp.allowed) {
    return fail(429, "rate_limited", "Too many sign-up attempts. Please try again later.",
      { retryAfterSec: rlIp.retryAfterSec });
  }
  const rlPhone = await hitRate(db, `signup_p:${phone}`, LIMITS.signupPerPhonePerHour, HOUR);
  if (!rlPhone.allowed) {
    return fail(429, "rate_limited", "Too many sign-up attempts for this number.",
      { retryAfterSec: rlPhone.retryAfterSec });
  }

  const existing = await db.get("SELECT id FROM users WHERE phone = ?", phone);
  if (existing) {
    return fail(400, "phone_taken", "This mobile number is already registered.");
  }

  const countRow = await db.get("SELECT COUNT(*) AS c FROM users");
  const userCount = Number(countRow?.c ?? 0);

  let referredBy = null;
  if (userCount === 0) {
    if (referral !== "FIRSTUSER") {
      return fail(400, "referral_invalid",
        "This is the first account — use the referral code FIRSTUSER.");
    }
  } else if (referral === "FIRSTUSER") {
    return fail(400, "referral_invalid", "Invalid referral code.");
  } else {
    const referrer = await db.get("SELECT id FROM users WHERE account_id = ?", referral);
    if (!referrer) {
      return fail(400, "referral_invalid", "Invalid referral code.");
    }
    referredBy = referrer.id;
  }

  const otpRes = await checkOtp(db, cfg, phone, "signup", otp, { consume: true });
  if (otpRes.error) return fail(400, otpRes.error, verifyMessage(otpRes.error));

  // Unique 8-digit account id (retry on collision).
  let accountId = null;
  for (let i = 0; i < 6; i++) {
    const candidate = randomAccountId();
    const clash = await db.get("SELECT id FROM users WHERE account_id = ?", candidate);
    if (!clash) {
      accountId = candidate;
      break;
    }
  }
  if (!accountId) {
    return fail(500, "internal", "Could not allocate an account ID. Please try again.");
  }

  const passwordHash = await hashPassword(password, cfg.sessionSecret, cfg.pbkdf2Iterations);
  const nowIso = new Date().toISOString();
  const insert = await db.run(
    `INSERT INTO users (account_id, name, phone, password_hash, referred_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    accountId, name, phone, passwordHash, referredBy, nowIso
  );
  if (!insert || insert.changes !== 1) {
    return fail(500, "internal", "Could not create the account. Please try again.");
  }

  return ok({ accountId });
}

/**
 * POST /api/auth/signin  { phone, password }
 * Failure counters: 5 per 15 min per number, 30 per hour per IP.
 */
export async function handleSignin({ db, cfg, ip, body }) {
  const phone = normalizePhone(body?.phone);
  const password = String(body?.password ?? "");
  if (!phone || !password) {
    return fail(400, "invalid_credentials", "Mobile number or password is incorrect.");
  }

  const phoneKey = `signin_f_p:${phone}`;
  const ipKey = `signin_f_i:${ip}`;
  const failsPhone = await peekRate(db, phoneKey, M15);
  const failsIp = await peekRate(db, ipKey, HOUR);
  if (failsPhone >= LIMITS.signinFailPerPhonePer15Min) {
    return fail(429, "too_many_attempts",
      "Too many failed sign-in attempts for this number. Please try again in 15 minutes.");
  }
  if (failsIp >= LIMITS.signinFailPerIpPerHour) {
    return fail(429, "too_many_attempts",
      "Too many failed sign-in attempts. Please try again later.");
  }

  const user = await db.get(
    "SELECT * FROM users WHERE phone = ?",
    phone
  );
  const valid = user
    ? await verifyPassword(password, user.password_hash, cfg.sessionSecret)
    : false;

  if (!user || !valid) {
    // burn both failure counters
    await hitRate(db, phoneKey, LIMITS.signinFailPerPhonePer15Min + 1, M15);
    await hitRate(db, ipKey, LIMITS.signinFailPerIpPerHour + 1, HOUR);
    return fail(401, "invalid_credentials", "Mobile number or password is incorrect.");
  }
  if (String(user.status ?? "Active") === "Suspended") {
    return fail(403, "account_suspended",
      "Your account has been suspended. Please contact support for assistance.");
  }

  await clearRate(db, phoneKey);
  await clearRate(db, ipKey);

  const token = randomHex(32);
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  await db.run(
    "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
    tokenHash, user.id, now + LIMITS.sessionTtlMs, now
  );

  const headers = {
    "Set-Cookie": sessionCookie(
      token,
      cfg.secure,
      Math.floor(LIMITS.sessionTtlMs / 1000)
    ),
  };
  const totals = await totalsFor(db, user.id);
  return ok({ user: { ...publicUser(user), totals } }, headers);
}

/** POST /api/auth/signout */
export async function handleSignout({ db, cfg, session }) {
  if (session) {
    const cookies = parseCookies(null);
    // token already resolved by the router; delete by hash lookup
    const tokenHash = await sha256Hex(session.__token);
    await db.run("DELETE FROM sessions WHERE token_hash = ?", tokenHash);
  }
  return ok({}, { "Set-Cookie": clearCookie(cfg.secure) });
}

/**
 * POST /api/auth/forgot/verify  { phone, code }
 * Verifies the reset OTP, consumes it and returns a short-lived resetToken.
 */
export async function handleForgotVerify({ db, cfg, ip, body }) {
  const phone = normalizePhone(body?.phone);
  const code = String(body?.code ?? "");
  if (!phone || !/^\d{6}$/.test(code)) {
    return fail(400, "otp_invalid", "Enter the 6-digit code.");
  }
  const rl = await hitRate(db, `verify_i:${ip}`, LIMITS.verifyPerIpPerHour, HOUR);
  if (!rl.allowed) {
    return fail(429, "rate_limited", "Too many attempts. Please try again later.",
      { retryAfterSec: rl.retryAfterSec });
  }
  const user = await db.get("SELECT id FROM users WHERE phone = ?", phone);
  if (!user) return fail(404, "phone_not_found", "No account found with this mobile number.");

  const res = await checkOtp(db, cfg, phone, "reset", code, { consume: true });
  if (res.error) return fail(400, res.error, verifyMessage(res.error));

  const resetToken = await signResetToken({ phone }, cfg.sessionSecret, LIMITS.resetTokenTtlMs);
  return ok({ expiresInSec: LIMITS.resetTokenTtlMs / 1000, resetToken });
}

/** POST /api/auth/forgot/reset  { resetToken, password, confirmPassword } */
export async function handleForgotReset({ db, cfg, ip, body }) {
  const resetToken = String(body?.resetToken ?? "");
  const password = String(body?.password ?? "");
  const confirmPassword = String(body?.confirmPassword ?? "");

  const rl = await hitRate(db, `reset_i:${ip}`, LIMITS.resetPerIpPerHour, HOUR);
  if (!rl.allowed) {
    return fail(429, "rate_limited", "Too many attempts. Please try again later.",
      { retryAfterSec: rl.retryAfterSec });
  }

  const payload = await verifyResetToken(resetToken, cfg.sessionSecret);
  if (!payload?.phone) {
    return fail(400, "reset_token_invalid",
      "Your verification has expired. Please start the reset again.");
  }
  if (password.length < 6 || password.length > 72) {
    return fail(400, "password_weak", "Password must be at least 6 characters.");
  }
  if (password !== confirmPassword) {
    return fail(400, "password_mismatch", "Passwords do not match.");
  }

  const user = await db.get("SELECT id FROM users WHERE phone = ?", payload.phone);
  if (!user) return fail(404, "phone_not_found", "No account found with this mobile number.");

  const passwordHash = await hashPassword(password, cfg.sessionSecret, cfg.pbkdf2Iterations);
  await db.batch([
    { sql: "UPDATE users SET password_hash = ? WHERE id = ?", params: [passwordHash, user.id] },
    { sql: "DELETE FROM sessions WHERE user_id = ?", params: [user.id] },
  ]);
  return ok();
}

/** POST /api/auth/change-password  { oldPassword, newPassword, confirmPassword } (auth) */
export async function handleChangePassword({ db, cfg, session, body }) {
  const oldPassword = String(body?.oldPassword ?? "");
  const newPassword = String(body?.newPassword ?? "");
  const confirmPassword = String(body?.confirmPassword ?? "");

  if (!oldPassword || newPassword.length < 6 || newPassword.length > 72) {
    return fail(400, "password_weak",
      "Enter your old password and a new password (min 6 chars).");
  }
  if (newPassword !== confirmPassword) {
    return fail(400, "password_mismatch", "New password and confirm password do not match.");
  }

  const user = await db.get("SELECT * FROM users WHERE id = ?", session.id);
  if (!user) return fail(401, "unauthorized", "Please sign in to continue.");

  const valid = await verifyPassword(oldPassword, user.password_hash, cfg.sessionSecret);
  if (!valid) {
    return fail(400, "old_password_wrong", "Your current (old) password is incorrect.");
  }
  if (await verifyPassword(newPassword, user.password_hash, cfg.sessionSecret)) {
    return fail(400, "password_same", "The new password must be different from the old one.");
  }

  const passwordHash = await hashPassword(newPassword, cfg.sessionSecret, cfg.pbkdf2Iterations);
  const tokenHash = await sha256Hex(session.__token);
  await db.batch([
    { sql: "UPDATE users SET password_hash = ? WHERE id = ?", params: [passwordHash, user.id] },
    { sql: "DELETE FROM sessions WHERE user_id = ? AND token_hash != ?", params: [user.id, tokenHash] },
  ]);
  return ok();
}

/** GET /api/auth/referral-check?code=XXXX — public, for the live "valid code" tick. */
export async function handleReferralCheck({ db, ip, url }) {
  const code = String(url.searchParams.get("code") ?? "").trim().toUpperCase();
  if (!code) return ok({ valid: false, firstUser: false });
  const rl = await hitRate(db, `refchk_i:${ip}`, LIMITS.referralCheckPerIpPerHour, HOUR);
  if (!rl.allowed) {
    return fail(429, "rate_limited", "Too many checks. Please wait a moment.",
      { retryAfterSec: rl.retryAfterSec });
  }
  const countRow = await db.get("SELECT COUNT(*) AS c FROM users");
  const userCount = Number(countRow?.c ?? 0);
  if (userCount === 0) {
    return ok({ valid: code === "FIRSTUSER", firstUser: true });
  }
  if (code === "FIRSTUSER") return ok({ valid: false, firstUser: false });
  const referrer = await db.get("SELECT id FROM users WHERE account_id = ?", code);
  return ok({ valid: !!referrer, firstUser: false });
}

/** GET /api/me (auth) */
export async function handleMe({ db, session }) {
  const user = await db.get("SELECT * FROM users WHERE id = ?", session.id);
  if (!user) return fail(401, "unauthorized", "Please sign in to continue.");
  const totals = await totalsFor(db, session.id);
  /* Unread cashback payment → the member app shows the cashback popup once. */
  let cashbackPopup = null;
  const cbRow = await db.get(
    `SELECT id, type_label, amount, source, created_at FROM cashback_payments
     WHERE user_id = ? AND read = 0 ORDER BY created_at DESC, id DESC LIMIT 1`,
    session.id
  );
  if (cbRow) {
    cashbackPopup = {
      id: cbRow.id,
      typeLabel: cbRow.type_label,
      amount: Number(cbRow.amount),
      source: cbRow.source || "",
      createdAt: cbRow.created_at,
    };
  }
  return ok({
    user: { ...publicUser(user), totals, impersonated: Number(session.__impersonated) === 1 },
    cashbackPopup,
  });
}

/**
 * POST /api/me/avatar  { image: "data:image/jpeg;base64,..." } (auth)
 * The client downscales to a small JPEG before upload; the server re-checks
 * the size cap and the mime type.
 */
export async function handleAvatar({ db, session, body }) {
  const image = String(body?.image ?? "");
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(image);
  if (!m) {
    return fail(400, "avatar_invalid", "Only JPG, PNG or WEBP photos are allowed.");
  }
  if (image.length > AVATAR_MAX_CHARS) {
    return fail(400, "avatar_too_large", "Photo is too large after processing. Try a smaller image.");
  }
  const rl = await hitRate(db, `avatar_u:${session.id}`, LIMITS.avatarPerUserPerHour, HOUR);
  if (!rl.allowed) {
    return fail(429, "rate_limited", "Too many uploads. Please try again later.",
      { retryAfterSec: rl.retryAfterSec });
  }
  await db.run("UPDATE users SET avatar = ? WHERE id = ?", image, session.id);
  return ok({ avatar: image });
}

/** GET /api/ledger?limit=50&offset=0 (auth) — all wallet transactions, newest first. */
export async function handleLedger({ db, session, url }) {
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "20", 10) || 20, 1), 200);
  const offset = Math.max(parseInt(url.searchParams.get("offset") ?? "0", 10) || 0, 0);
  const items = await db.all(
    `SELECT id, type, amount, status, meta, created_at
     FROM transactions WHERE user_id = ?
     ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    session.id, limit, offset
  );
  const totalRow = await db.get(
    "SELECT COUNT(*) AS c FROM transactions WHERE user_id = ?",
    session.id
  );
  return ok({
    total: Number(totalRow?.c ?? 0),
    items: items.map((row) => {
      let meta = {};
      try {
        meta = row.meta ? JSON.parse(row.meta) : {};
      } catch {
        meta = {};
      }
      return {
        id: row.id,
        type: row.type,
        amount: Number(row.amount),
        status: row.status,
        meta,
        createdAt: row.created_at,
      };
    }),
  });
}

/**
 * POST /api/wallet/transfer  { source: 'fd' | 'ref', amount } (auth)
 * Moves money from the Fixed Deposit profit wallet or the Refer Commission
 * wallet into the Main wallet. The UPDATE is conditional on the source
 * balance, so a concurrent transfer can never overdraw.
 */
export async function handleTransfer({ db, session, body }) {
  const source = body?.source;
  const amount = Number(body?.amount);
  if (source !== "fd" && source !== "ref") {
    return fail(400, "source_invalid", "Choose a wallet to transfer from.");
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return fail(400, "invalid_amount", "Enter a valid transfer amount.");
  }
  // max 2 decimal places
  if (Math.abs(Math.round(amount * 100) - amount * 100) > 1e-6) {
    return fail(400, "invalid_amount", "Enter a valid transfer amount.");
  }
  const rounded = Math.round(amount * 100) / 100;
  if (rounded > 99_999_999) {
    return fail(400, "invalid_amount", "Enter a valid transfer amount.");
  }

  const rl = await hitRate(db, `transfer_u:${session.id}`, LIMITS.transferPerUserPerHour, HOUR);
  if (!rl.allowed) {
    return fail(429, "rate_limited", "Too many transfers. Please try again later.",
      { retryAfterSec: rl.retryAfterSec });
  }

  const user = await db.get("SELECT * FROM users WHERE id = ?", session.id);
  if (!user) return fail(401, "unauthorized", "Please sign in to continue.");
  const status = String(user.status ?? "Active");
  if (status === "Suspended") {
    return fail(403, "account_suspended",
      "Your account has been suspended. Please contact support for assistance.");
  }
  if (status === "Hold") {
    return fail(403, "account_hold",
      "Your account is on hold — transfers are temporarily disabled.");
  }

  const srcCol = source === "fd" ? "fd_balance" : "ref_balance";
  const available = Number(user[srcCol]) || 0;
  if (rounded > available + 1e-9) {
    return fail(400, "insufficient_balance", "Amount exceeds available balance.");
  }

  // Conditional, race-safe update: succeeds only if the balance is still enough.
  const updated = await db.run(
    `UPDATE users
     SET main_balance = main_balance + ?, ${srcCol} = ${srcCol} - ?
     WHERE id = ? AND ${srcCol} >= ?`,
    rounded, rounded, session.id, rounded
  );
  if (!updated || updated.changes === 0) {
    return fail(400, "insufficient_balance", "Amount exceeds available balance.");
  }

  // Read the fresh balances and derive the before-values.
  const fresh = await db.get(
    "SELECT main_balance, fd_balance, ref_balance FROM users WHERE id = ?",
    session.id
  );
  const after = {
    main: Number(fresh.main_balance),
    fd: Number(fresh.fd_balance),
    ref: Number(fresh.ref_balance),
  };
  const before = {
    main: source === "fd" ? after.main - rounded : after.main,
    fd: source === "fd" ? after.fd + rounded : after.fd,
    ref: source === "ref" ? after.ref + rounded : after.ref,
  };

  // Unique 6-digit transaction id.
  let txnId = randomTxnId();
  for (let i = 0; i < 4; i++) {
    const clash = await db.get("SELECT id FROM transactions WHERE id = ?", txnId);
    if (!clash) break;
    txnId = randomTxnId();
  }

  const meta = {
    from: source,
    to: "main",
    fromBefore: before[source],
    fromAfter: after[source],
    mainBefore: before.main,
    mainAfter: after.main,
  };
  const createdAt = new Date().toISOString();
  await db.run(
    `INSERT INTO transactions (id, user_id, type, amount, status, meta, created_at)
     VALUES (?, ?, ?, ?, 'completed', ?, ?)`,
    txnId,
    session.id,
    source === "fd" ? "transfer_fd_to_main" : "transfer_ref_to_main",
    rounded,
    JSON.stringify(meta),
    createdAt
  );

  return ok({
    wallets: after,
    transaction: {
      id: txnId,
      type: source === "fd" ? "transfer_fd_to_main" : "transfer_ref_to_main",
      amount: rounded,
      status: "completed",
      meta,
      createdAt,
    },
  });
}

/* ================================================================== */
/* Fixed Deposit packages                                              */
/* ================================================================== */

function parseFeatures(raw) {
  try {
    const arr = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(arr) ? arr.map((x) => String(x)) : [];
  } catch {
    return [];
  }
}

function packageRow(row, { includePopup = false } = {}) {
  const out = {
    id: Number(row.id),
    slug: row.slug,
    name: row.name,
    type: row.type === "range" ? "range" : "fixed",
    badge: row.badge || "",
    payoutLabel: row.payout_label || "",
    payoutSub: row.payout_sub || "",
    dailyRate: row.daily_rate == null ? null : Number(row.daily_rate),
    fixedAmount: row.fixed_amount == null ? null : Number(row.fixed_amount),
    minAmount: row.min_amount == null ? null : Number(row.min_amount),
    maxAmount: row.max_amount == null ? null : Number(row.max_amount),
    shortDesc: row.short_desc || "",
    features: parseFeatures(row.features),
    popupNote: row.popup_note || "",
    sortOrder: Number(row.sort_order) || 0,
    active: Number(row.active) === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (includePopup) out.popupImage = row.popup_image || null;
  return out;
}

function tierRow(row) {
  return {
    id: Number(row.id),
    packageId: Number(row.package_id),
    label: row.label,
    days: Number(row.days),
    rate: Number(row.rate),
    sortOrder: Number(row.sort_order) || 0,
  };
}

async function tiersFor(db, packageId) {
  const rows = await db.all(
    "SELECT * FROM package_tiers WHERE package_id = ? ORDER BY sort_order, days",
    packageId
  );
  return rows.map(tierRow);
}

/** GET /api/packages — public list of active packages (no popup image). */
export async function handlePackagesList({ db, url }) {
  const rows = await db.all(
    "SELECT * FROM packages WHERE active = 1 ORDER BY sort_order, id"
  );
  const items = [];
  for (const row of rows) {
    const pkg = packageRow(row);
    pkg.tiers = await tiersFor(db, pkg.id);
    items.push(pkg);
  }
  return ok({ items });
}

/** GET /api/packages/:slug — public package details incl. popup photo. */
export async function handlePackageDetail({ db, url, slug }) {
  const row = await db.get(
    "SELECT * FROM packages WHERE slug = ? AND active = 1",
    String(slug ?? "")
  );
  if (!row) return fail(404, "package_not_found", "This package does not exist.");
  const pkg = packageRow(row, { includePopup: true });
  pkg.tiers = await tiersFor(db, pkg.id);
  return ok({ package: pkg });
}

function orderRow(row) {
  return {
    id: row.id,
    userId: Number(row.user_id),
    packageId: Number(row.package_id),
    packageName: row.package_name,
    packageSlug: row.package_slug,
    amount: Number(row.amount),
    dailyRate: Number(row.daily_rate),
    tierId: row.tier_id == null ? null : Number(row.tier_id),
    tierLabel: row.tier_label,
    tierDays: row.tier_days == null ? null : Number(row.tier_days),
    startAt: row.start_at,
    maturityAt: row.maturity_at,
    status: row.status,
    createdAt: row.created_at,
  };
}

/** GET /api/fd (auth) — the member's FD wallet summary + active orders. */
export async function handleFdSummary({ db, session }) {
  const user = await db.get("SELECT fd_balance FROM users WHERE id = ?", session.id);
  if (!user) return fail(401, "unauthorized", "Please sign in to continue.");
  const orders = await db.all(
    `SELECT * FROM fd_orders WHERE user_id = ? AND status = 'active'
     ORDER BY created_at DESC, id DESC`,
    session.id
  );
  const earnedRow = await db.get(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM transactions
     WHERE user_id = ? AND type = 'fd_profit' AND status = 'completed'`,
    session.id
  );
  const items = [];
  for (const row of orders) {
    const out = orderRow(row);
    const earned = await db.get(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM transactions
       WHERE user_id = ? AND type = 'fd_profit' AND status = 'completed'
         AND json_extract(meta, '$.order') = ?`,
      session.id, out.id
    );
    out.earned = Number(earned?.total ?? 0);
    items.push(out);
  }
  return ok({
    totalLocked: Number(user.fd_balance) || 0,
    activePlans: orders.length,
    totalEarned: Number(earnedRow?.total ?? 0),
    orders: items,
  });
}

function fdMoneyError(amount) {
  if (!Number.isFinite(amount) || amount <= 0) return "invalid_amount";
  if (Math.abs(Math.round(amount * 100) - amount * 100) > 1e-6) return "invalid_amount";
  return null;
}

/**
 * POST /api/fd/lock  { slug, amount, tierId? } (auth)
 * Moves the lock amount from Main wallet to the FD (locked) wallet and
 * creates an fd_orders row. The balance move is conditional (race-safe).
 */
export async function handleFdLock({ db, cfg, session, body }) {
  const slug = String(body?.slug ?? "").trim();
  const amount = Number(body?.amount);
  const tierId = body?.tierId != null && body?.tierId !== "" ? Number(body.tierId) : null;

  if (!slug) return fail(400, "package_required", "Choose a package to lock.");
  const moneyErr = fdMoneyError(amount);
  if (moneyErr) return fail(400, moneyErr, "Enter a valid lock amount.");

  const rl = await hitRate(db, `fdlock_u:${session.id}`, LIMITS.fdLockPerUserPerHour, HOUR);
  if (!rl.allowed) {
    return fail(429, "rate_limited", "Too many lock attempts. Please try again later.",
      { retryAfterSec: rl.retryAfterSec });
  }

  const pkgRow = await db.get(
    "SELECT * FROM packages WHERE slug = ? AND active = 1",
    slug
  );
  if (!pkgRow) return fail(404, "package_not_found", "This package is not available.");
  const pkg = packageRow(pkgRow);

  const user = await db.get("SELECT * FROM users WHERE id = ?", session.id);
  if (!user) return fail(401, "unauthorized", "Please sign in to continue.");
  const status = String(user.status ?? "Active");
  if (status === "Suspended") {
    return fail(403, "account_suspended",
      "Your account has been suspended. Please contact support for assistance.");
  }
  if (status === "Hold") {
    return fail(403, "account_hold",
      "Your account is on hold — new locks are temporarily disabled.");
  }

  const rounded = Math.round(amount * 100) / 100;
  let dailyRate = 0;
  let tier = null;
  let maturityAt = null;

  if (pkg.type === "fixed") {
    const fixed = Number(pkg.fixedAmount ?? 0);
    if (fixed <= 0 || Math.abs(rounded - fixed) > 1e-9) {
      return fail(400, "amount_mismatch",
        `This plan locks a fixed amount of ${fixed.toFixed(2)} only.`);
    }
    dailyRate = Number(pkg.dailyRate ?? 0);
    if (dailyRate <= 0) {
      return fail(500, "package_config", "Package configuration error. Please contact support.");
    }
  } else {
    const min = Number(pkg.minAmount ?? 0) || 0;
    const max = pkg.maxAmount != null && Number(pkg.maxAmount) > 0 ? Number(pkg.maxAmount) : null;
    if (rounded < min) {
      return fail(400, "amount_range", `Minimum lock amount for this plan is ${min.toFixed(2)}.`);
    }
    if (max != null && rounded > max) {
      return fail(400, "amount_range", `Maximum lock amount for this plan is ${max.toFixed(2)}.`);
    }
    if (tierId == null) {
      return fail(400, "tier_required", "Choose a lock duration first.");
    }
    tier = await db.get(
      "SELECT * FROM package_tiers WHERE id = ? AND package_id = ?",
      tierId, pkg.id
    );
    if (!tier) return fail(400, "tier_required", "Choose a lock duration first.");
    dailyRate = Number(tier.rate);
    if (dailyRate <= 0 || Number(tier.days) <= 0) {
      return fail(500, "package_config", "Package configuration error. Please contact support.");
    }
    maturityAt = new Date(Date.now() + Number(tier.days) * 86400000).toISOString();
  }

  // Race-safe move: main -> fd, only when the main balance still covers it.
  const updated = await db.run(
    `UPDATE users
     SET main_balance = main_balance - ?, fd_balance = fd_balance + ?
     WHERE id = ? AND main_balance >= ?`,
    rounded, rounded, session.id, rounded
  );
  if (!updated || updated.changes === 0) {
    return fail(400, "insufficient_balance",
      "Insufficient Main Wallet balance for this lock.");
  }

  const fresh = await db.get(
    "SELECT main_balance, fd_balance, ref_balance FROM users WHERE id = ?",
    session.id
  );
  const after = {
    main: Number(fresh.main_balance),
    fd: Number(fresh.fd_balance),
    ref: Number(fresh.ref_balance),
  };
  const before = {
    main: after.main + rounded,
    fd: after.fd - rounded,
    ref: after.ref,
  };

  // Unique FDR-XXXXXX public order id.
  let orderId = "FDR-" + randomOrderId();
  for (let i = 0; i < 5; i++) {
    const clash = await db.get("SELECT id FROM fd_orders WHERE id = ?", orderId);
    if (!clash) break;
    orderId = "FDR-" + randomOrderId();
  }

  const nowIso = new Date().toISOString();
  await db.run(
    `INSERT INTO fd_orders (id, user_id, package_id, package_name, package_slug, amount,
        daily_rate, tier_id, tier_label, tier_days, start_at, maturity_at, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
    orderId, session.id, pkg.id, pkg.name, pkg.slug, rounded,
    dailyRate, tier ? tier.id : null, tier ? tier.label : null, tier ? Number(tier.days) : null,
    nowIso, maturityAt, nowIso
  );

  const txnId = randomTxnId();
  const meta = {
    order: orderId,
    package: pkg.name,
    slug: pkg.slug,
    dailyRate,
    tierLabel: tier ? tier.label : null,
    tierDays: tier ? Number(tier.days) : null,
    maturityAt,
    mainBefore: before.main,
    mainAfter: after.main,
    fdBefore: before.fd,
    fdAfter: after.fd,
  };
  await db.run(
    `INSERT INTO transactions (id, user_id, type, amount, status, meta, created_at)
     VALUES (?, ?, 'fd_lock', ?, 'completed', ?, ?)`,
    txnId, session.id, rounded, JSON.stringify(meta), nowIso
  );

  /* Package Buying Cashback — auto-credited on every successful lock when
     the admin-configured rule is active (percent of the locked amount). */
  let cashback = null;
  const cbRule = await db.get(
    "SELECT * FROM cashback_rules WHERE key = 'package' AND active = 1"
  );
  if (cbRule && Number(cbRule.percent) > 0 && rounded >= Number(cbRule.min_amount ?? 0)) {
    let cash = (rounded * Number(cbRule.percent)) / 100;
    const cap = Number(cbRule.max_cashback ?? 0);
    if (cap > 0) cash = Math.min(cash, cap);
    cash = Math.round(cash * 100) / 100;
    if (cash > 0) {
      await db.run(
        "UPDATE users SET main_balance = main_balance + ? WHERE id = ?",
        cash, session.id
      );
      const cbFresh = await db.get(
        "SELECT main_balance, fd_balance, ref_balance FROM users WHERE id = ?",
        session.id
      );
      after.main = Number(cbFresh.main_balance);
      const cbId = "CB-" + randomOrderId();
      await db.run(
        `INSERT INTO cashback_payments (id, user_id, rule_key, type_label, amount, source, read, created_at)
         VALUES (?, ?, 'package', ?, ?, ?, 0, ?)`,
        cbId, session.id, String(cbRule.label ?? "Package Buying Cashback"), cash, orderId, nowIso
      );
      const cbTxnId = randomTxnId();
      await db.run(
        `INSERT INTO transactions (id, user_id, type, amount, status, meta, created_at)
         VALUES (?, ?, 'cashback', ?, 'completed', ?, ?)`,
        cbTxnId, session.id, cash,
        JSON.stringify({ cashbackId: cbId, source: orderId, label: cbRule.label }),
        nowIso
      );
      cashback = { id: cbId, typeLabel: String(cbRule.label ?? "Package Buying Cashback"), amount: cash };
    }
  }

  return ok({
    order: {
      id: orderId,
      packageName: pkg.name,
      packageSlug: pkg.slug,
      amount: rounded,
      dailyRate,
      tierLabel: tier ? tier.label : null,
      tierDays: tier ? Number(tier.days) : null,
      startAt: nowIso,
      maturityAt,
    },
    wallets: after,
    cashback,
  });
}

/* ================================================================== */
/* Admin panel backend (same database, same logic)                     */
/* ================================================================== */

function adminCookie(token, secure, maxAgeSec) {
  const flags = [
    `${ADMIN_COOKIE_NAME}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure) flags.push("Secure");
  return flags.join("; ");
}

function adminClearCookie(secure) {
  const flags = [
    `${ADMIN_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (secure) flags.push("Secure");
  return flags.join("; ");
}

/** Resolve the admin session (or null) from the admin cookie. */
export async function resolveAdminSession(db, request) {
  const cookies = parseCookies(request.headers.get("cookie"));
  const token = cookies[ADMIN_COOKIE_NAME];
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db.get(
    "SELECT * FROM admin_sessions WHERE token_hash = ?",
    tokenHash
  );
  if (!row) return null;
  if (Number(row.expires_at) < Date.now()) {
    await db.run("DELETE FROM admin_sessions WHERE token_hash = ?", tokenHash);
    return null;
  }
  return { adminId: row.admin_id, tokenHash };
}

export async function adminGuard(db, request, cfg) {  const admin = await resolveAdminSession(db, request);
  if (!admin) {
    return {
      response: fail(401, "unauthorized", "Admin sign-in required."),
      admin: null,
    };
  }
  return { response: null, admin };
}

export async function audit(db, adminId, action, detail) {
  await db.run(
    "INSERT INTO admin_audit (admin_id, action, detail, created_at) VALUES (?, ?, ?, ?)",
    String(adminId ?? "root"), action,
    detail ? JSON.stringify(detail) : null,
    new Date().toISOString()
  );
}

/** POST /api/admin/login  { email, password } */
export async function handleAdminLogin({ db, cfg, ip, body }) {
  const email = String(body?.email ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");
  if (!email || !password) {
    return fail(400, "invalid_credentials", "Invalid administrator email or password.");
  }
  const rl = await hitRate(db, `adminlogin_i:${ip}`, 10, M15);
  if (!rl.allowed) {
    return fail(429, "too_many_attempts",
      "Too many failed admin sign-in attempts. Please try again later.");
  }
  const emailOk = timingSafeEqual(email, String(cfg.adminEmail ?? ADMIN_EMAIL_DEFAULT).toLowerCase());
  const passwordOk = timingSafeEqual(
    password,
    String(cfg.adminPassword ?? ADMIN_PASSWORD_DEFAULT)
  );
  if (!emailOk || !passwordOk) {
    return fail(401, "invalid_credentials", "Invalid administrator email or password.");
  }
  const token = randomHex(32);
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  await db.run(
    `INSERT INTO admin_sessions (token_hash, admin_id, expires_at, created_at)
     VALUES (?, 'root', ?, ?)`,
    tokenHash, now + LIMITS.adminSessionTtlMs, now
  );
  return ok(
    { admin: { id: "root", email: String(cfg.adminEmail ?? ADMIN_EMAIL_DEFAULT) } },
    { "Set-Cookie": adminCookie(token, cfg.secure, Math.floor(LIMITS.adminSessionTtlMs / 1000)) }
  );
}

/** POST /api/admin/logout */
export async function handleAdminLogout({ db, cfg, admin }) {
  if (admin?.tokenHash) {
    await db.run("DELETE FROM admin_sessions WHERE token_hash = ?", admin.tokenHash);
  }
  return ok({}, { "Set-Cookie": adminClearCookie(cfg.secure) });
}

/** GET /api/admin/me */
export async function handleAdminMe({ cfg, admin }) {
  return ok({ admin: { id: admin.adminId, email: String(cfg.adminEmail ?? ADMIN_EMAIL_DEFAULT) } });
}

/** GET /api/admin/overview — dashboard stats (real database numbers). */
export async function handleAdminOverview({ db }) {
  const usersRow = await db.get(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) AS active,
            SUM(CASE WHEN status = 'Hold' THEN 1 ELSE 0 END) AS hold,
            SUM(CASE WHEN status = 'Suspended' THEN 1 ELSE 0 END) AS suspended
     FROM users`
  );
  const balanceRow = await db.get(
    `SELECT COALESCE(SUM(main_balance), 0) AS main,
            COALESCE(SUM(fd_balance), 0) AS fd,
            COALESCE(SUM(ref_balance), 0) AS ref
     FROM users`
  );
  const txRow = await db.get(
    `SELECT
       COALESCE(SUM(CASE WHEN type = 'top_up' AND status = 'completed' THEN amount ELSE 0 END), 0) AS deposit,
       COALESCE(SUM(CASE WHEN type = 'withdrawal' AND status = 'completed' THEN amount ELSE 0 END), 0) AS withdraw
     FROM transactions`
  );
  const fdRow = await db.get(
    `SELECT COUNT(*) AS activePlans, COALESCE(SUM(amount), 0) AS locked
     FROM fd_orders WHERE status = 'active'`
  );
  const pkgRow = await db.get(
    "SELECT COUNT(*) AS total FROM packages WHERE active = 1"
  );
  const pendRow = await db.get(
    `SELECT
       (SELECT COUNT(*) FROM withdrawal_requests WHERE status = 'Pending') AS withdrawals,
       (SELECT COUNT(*) FROM salary_applications WHERE status = 'Pending') AS salaryApps,
       (SELECT COALESCE(SUM(requested_amount), 0) FROM withdrawal_requests WHERE status = 'Pending') AS withdrawAmount,
       (SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE type = 'cashback' AND status = 'completed') AS cashbackTotal
     `
  );
  return ok({
    pending: {
      withdrawals: Number(pendRow?.withdrawals ?? 0),
      withdrawAmount: Number(pendRow?.withdrawAmount ?? 0),
      salaryApps: Number(pendRow?.salaryApps ?? 0),
      cashbackTotal: Number(pendRow?.cashbackTotal ?? 0),
    },
    users: {
      total: Number(usersRow?.total ?? 0),
      active: Number(usersRow?.active ?? 0),
      hold: Number(usersRow?.hold ?? 0),
      suspended: Number(usersRow?.suspended ?? 0),
    },
    balances: {
      main: Number(balanceRow?.main ?? 0),
      fd: Number(balanceRow?.fd ?? 0),
      ref: Number(balanceRow?.ref ?? 0),
    },
    totals: {
      deposit: Number(txRow?.deposit ?? 0),
      withdraw: Number(txRow?.withdraw ?? 0),
    },
    fd: {
      activePlans: Number(fdRow?.activePlans ?? 0),
      locked: Number(fdRow?.locked ?? 0),
    },
    packages: Number(pkgRow?.total ?? 0),
  });
}

function adminUserRow(row) {
  return {
    id: Number(row.id),
    accountId: row.account_id,
    name: row.name,
    phone: row.phone,
    status: String(row.status ?? "Active"),
    mainBalance: Number(row.main_balance) || 0,
    fdBalance: Number(row.fd_balance) || 0,
    refBalance: Number(row.ref_balance) || 0,
    totalDeposit: Number(row.total_deposit ?? row.totalDeposit ?? 0),
    totalWithdraw: Number(row.total_withdraw ?? row.totalWithdraw ?? 0),
    directRefs: Number(row.direct_refs ?? 0),
    avatar: row.avatar || null,
    createdAt: row.created_at,
  };
}

export const USERS_LIST_SQL = `
  SELECT u.id, u.account_id, u.name, u.phone, u.status, u.avatar, u.referred_by,
         u.main_balance, u.fd_balance, u.ref_balance, u.created_at,
         COALESCE(d.total, 0) AS total_deposit,
         COALESCE(w.total, 0) AS total_withdraw,
         (SELECT COUNT(*) FROM users r WHERE r.referred_by = u.id) AS direct_refs
  FROM users u
  LEFT JOIN (SELECT user_id, SUM(amount) AS total FROM transactions
             WHERE type = 'top_up' AND status = 'completed' GROUP BY user_id) d
         ON d.user_id = u.id
  LEFT JOIN (SELECT user_id, SUM(amount) AS total FROM transactions
             WHERE type = 'withdrawal' AND status = 'completed' GROUP BY user_id) w
         ON w.user_id = u.id`;

/** GET /api/admin/users?search=&limit=&offset= */
export async function handleAdminUsers({ db, url }) {
  const search = String(url.searchParams.get("search") ?? "").trim();
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "200", 10) || 200, 1), 500);
  let rows;
  if (search) {
    const like = `%${search.toLowerCase()}%`;
    rows = await db.all(
      `${USERS_LIST_SQL}
       WHERE LOWER(u.name) LIKE ? OR u.phone LIKE ? OR LOWER(u.account_id) LIKE ?
       ORDER BY u.id DESC LIMIT ?`,
      like, like, like, limit
    );
  } else {
    rows = await db.all(`${USERS_LIST_SQL} ORDER BY u.id DESC LIMIT ?`, limit);
  }
  return ok({ items: rows.map(adminUserRow) });
}

/** GET /api/admin/users/:id — full member profile for the admin panel. */
export async function handleAdminUserDetail({ db, id }) {
  const rows = await db.all(`${USERS_LIST_SQL} WHERE u.id = ? LIMIT 1`, Number(id));
  const row = rows[0];
  if (!row) return fail(404, "user_not_found", "Member not found.");
  const user = adminUserRow(row);

  const upline = row.referred_by
    ? await db.get("SELECT id, account_id, name, phone FROM users WHERE id = ?", row.referred_by)
    : null;

  const l1 = await db.all(`${USERS_LIST_SQL} WHERE u.referred_by = ? ORDER BY u.id DESC`, user.id);
  const l1Ids = l1.map((r) => Number(r.id));
  let l2 = [];
  let l3 = [];
  if (l1Ids.length > 0) {
    const placeholders = l1Ids.map(() => "?").join(",");
    l2 = await db.all(
      `${USERS_LIST_SQL} WHERE u.referred_by IN (${placeholders}) ORDER BY u.id DESC`,
      ...l1Ids
    );
    const l2Ids = l2.map((r) => Number(r.id));
    if (l2Ids.length > 0) {
      const ph2 = l2Ids.map(() => "?").join(",");
      l3 = await db.all(
        `${USERS_LIST_SQL} WHERE u.referred_by IN (${ph2}) ORDER BY u.id DESC`,
        ...l2Ids
      );
    }
  }

  const orders = await db.all(
    "SELECT * FROM fd_orders WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50",
    user.id
  );
  const tx = await db.all(
    `SELECT id, type, amount, status, meta, created_at FROM transactions
     WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 30`,
    user.id
  );

  return ok({
    user: { ...user, upline: upline ? { id: upline.id, accountId: upline.account_id, name: upline.name, phone: upline.phone } : null },
    levels: {
      level1: l1.map(adminUserRow),
      level2: l2.map(adminUserRow),
      level3: l3.map(adminUserRow),
      total: l1.length + l2.length + l3.length,
    },
    fdOrders: orders.map(orderRow),
    transactions: tx.map((r) => {
      let meta = {};
      try {
        meta = r.meta ? JSON.parse(r.meta) : {};
      } catch {
        meta = {};
      }
      return {
        id: r.id,
        type: r.type,
        amount: Number(r.amount),
        status: r.status,
        meta,
        createdAt: r.created_at,
      };
    }),
  });
}

/**
 * POST /api/admin/users/:id/status  { status: 'Active' | 'Hold' | 'Suspended' }
 */
export async function handleAdminUserStatus({ db, id, body, admin }) {
  const status = String(body?.status ?? "");
  if (status !== "Active" && status !== "Hold" && status !== "Suspended") {
    return fail(400, "status_invalid", "Invalid account status.");
  }
  const updated = await db.run(
    "UPDATE users SET status = ? WHERE id = ?",
    status, Number(id)
  );
  if (!updated || updated.changes === 0) {
    return fail(404, "user_not_found", "Member not found.");
  }
  await audit(db, admin.adminId, "user_status", { userId: Number(id), status });
  if (status === "Suspended") {
    await db.run("DELETE FROM sessions WHERE user_id = ?", Number(id));
  }
  return ok({ status });
}

/**
 * POST /api/admin/users/:id/balance
 * { wallet: 'main' | 'fd' | 'ref', action: 'add' | 'deduct', amount, note }
 * Writes a completed 'admin_adjust' ledger row so the member sees it too.
 */
export async function handleAdminUserBalance({ db, id, body, admin }) {
  const wallet = String(body?.wallet ?? "");
  const action = String(body?.action ?? "");
  const amount = Number(body?.amount);
  const note = String(body?.note ?? "").trim().slice(0, 300);

  if (wallet !== "main" && wallet !== "fd" && wallet !== "ref") {
    return fail(400, "wallet_invalid", "Choose a wallet.");
  }
  if (action !== "add" && action !== "deduct") {
    return fail(400, "action_invalid", "Invalid adjustment action.");
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return fail(400, "invalid_amount", "Enter a valid positive amount.");
  }
  const rounded = Math.round(amount * 100) / 100;
  if (rounded > 99_999_999) {
    return fail(400, "invalid_amount", "Enter a valid positive amount.");
  }

  const col = wallet === "main" ? "main_balance" : wallet === "fd" ? "fd_balance" : "ref_balance";
  const delta = action === "add" ? rounded : -rounded;
  const guard = action === "deduct" ? ` AND ${col} >= ?` : "";
  const guardParams = action === "deduct" ? [rounded] : [];

  const updated = await db.run(
    `UPDATE users SET ${col} = ${col} + ? WHERE id = ?${guard}`,
    delta, Number(id), ...guardParams
  );
  if (!updated || updated.changes === 0) {
    return fail(400, "insufficient_balance", "Insufficient balance in the selected wallet.");
  }

  const fresh = await db.get(
    "SELECT main_balance, fd_balance, ref_balance FROM users WHERE id = ?",
    Number(id)
  );
  const after = {
    main: Number(fresh.main_balance),
    fd: Number(fresh.fd_balance),
    ref: Number(fresh.ref_balance),
  };
  const before = { ...after, [wallet]: action === "add" ? after[wallet] - rounded : after[wallet] + rounded };

  let txnId = randomTxnId();
  for (let i = 0; i < 4; i++) {
    const clash = await db.get("SELECT id FROM transactions WHERE id = ?", txnId);
    if (!clash) break;
    txnId = randomTxnId();
  }
  const meta = {
    wallet,
    action,
    note,
    by: "admin",
    before,
    after,
  };
  const createdAt = new Date().toISOString();
  await db.run(
    `INSERT INTO transactions (id, user_id, type, amount, status, meta, created_at)
     VALUES (?, ?, 'admin_adjust', ?, 'completed', ?, ?)`,
    txnId, Number(id), rounded, JSON.stringify(meta), createdAt
  );
  await audit(db, admin.adminId, "balance_adjust", {
    userId: Number(id), wallet, action, amount: rounded, note, txnId,
  });

  return ok({
    transaction: { id: txnId, type: "admin_adjust", amount: rounded, status: "completed", meta, createdAt },
    wallets: after,
  });
}

/** GET /api/admin/orders?userId=&limit= — FD orders across the platform. */
export async function handleAdminOrders({ db, url }) {
  const userId = url.searchParams.get("userId");
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "100", 10) || 100, 1), 300);
  let rows;
  if (userId) {
    rows = await db.all(
      `SELECT o.*, u.name AS user_name, u.phone AS user_phone, u.account_id AS user_account
       FROM fd_orders o JOIN users u ON u.id = o.user_id
       WHERE o.user_id = ? ORDER BY o.created_at DESC, o.id DESC LIMIT ?`,
      Number(userId), limit
    );
  } else {
    rows = await db.all(
      `SELECT o.*, u.name AS user_name, u.phone AS user_phone, u.account_id AS user_account
       FROM fd_orders o JOIN users u ON u.id = o.user_id
       ORDER BY o.created_at DESC, o.id DESC LIMIT ?`,
      limit
    );
  }
  return ok({
    items: rows.map((row) => ({
      ...orderRow(row),
      userName: row.user_name,
      userPhone: row.user_phone,
      userAccount: row.user_account,
    })),
  });
}

/* ---- Admin: package management (full CRUD, incl. popup photo) ---- */

function sanitizeSlug(input, fallbackBase) {
  let s = String(input ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  if (!s) s = String(fallbackBase ?? "package").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "package";
  return s;
}

function validPopupImage(image) {
  if (image == null) return { keep: true };
  const s = String(image);
  if (s === "") return { value: null };
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(s);
  if (!m) return { error: "Only JPG, PNG or WEBP photos are allowed." };
  if (s.length > POPUP_IMAGE_MAX_CHARS) return { error: "Popup photo is too large. Use a smaller image." };
  return { value: s };
}

function packagePayloadError(body) {
  const name = String(body?.name ?? "").trim();
  if (name.length < 2 || name.length > 80) return "Enter a package name.";
  const type = body?.type === "range" ? "range" : body?.type === "fixed" ? "fixed" : null;
  if (!type) return "Choose the package type.";
  if (type === "fixed") {
    const fixed = Number(body?.fixedAmount);
    const rate = Number(body?.dailyRate);
    if (!Number.isFinite(fixed) || fixed <= 0) return "Enter a valid fixed lock amount.";
    if (!Number.isFinite(rate) || rate <= 0) return "Enter a valid daily profit percentage.";
  } else {
    const min = Number(body?.minAmount ?? 0);
    const max = body?.maxAmount == null || body?.maxAmount === "" ? null : Number(body?.maxAmount);
    if (!Number.isFinite(min) || min < 0) return "Enter a valid minimum amount.";
    if (max != null && (!Number.isFinite(max) || (max > 0 && max <= min))) {
      return "The maximum amount must be greater than the minimum.";
    }
    const tiers = Array.isArray(body?.tiers) ? body.tiers : [];
    if (tiers.length === 0) return "Add at least one lock duration.";
    for (const t of tiers) {
      const days = Number(t?.days);
      const rate = Number(t?.rate);
      if (!String(t?.label ?? "").trim()) return "Every lock duration needs a label.";
      if (!Number.isFinite(days) || days < 1 || days > 3650) return "Lock duration days must be between 1 and 3650.";
      if (!Number.isFinite(rate) || rate <= 0) return "Every lock duration needs a profit percentage.";
    }
  }
  return null;
}

async function savePackageTiers(db, packageId, tiers) {
  await db.run("DELETE FROM package_tiers WHERE package_id = ?", packageId);
  let sort = 0;
  for (const t of tiers) {
    sort += 1;
    await db.run(
      `INSERT INTO package_tiers (package_id, label, days, rate, sort_order)
       VALUES (?, ?, ?, ?, ?)`,
      packageId,
      String(t.label).trim(),
      Math.round(Number(t.days)),
      Number(t.rate),
      Number(t.sortOrder) || sort
    );
  }
}

/** GET /api/admin/packages — every package (incl. inactive) with tiers. */
export async function handleAdminPackages({ db }) {
  const rows = await db.all("SELECT * FROM packages ORDER BY sort_order, id");
  const items = [];
  for (const row of rows) {
    const pkg = packageRow(row, { includePopup: true });
    pkg.tiers = await tiersFor(db, pkg.id);
    items.push(pkg);
  }
  return ok({ items });
}

/** POST /api/admin/packages — create. */
export async function handleAdminPackageCreate({ db, body, admin }) {
  const error = packagePayloadError(body);
  if (error) return fail(400, "package_invalid", error);

  let slug = sanitizeSlug(body?.slug, body?.name);
  const clash = await db.get("SELECT id FROM packages WHERE slug = ?", slug);
  if (clash) slug = `${slug}-${randomOrderId().toLowerCase().slice(0, 4)}`;

  const popup = validPopupImage(body?.popupImage);
  if (popup.error) return fail(400, "popup_invalid", popup.error);
  if (popup.keep) return fail(400, "popup_invalid", "Popup photo missing.");

  const nowIso = new Date().toISOString();
  const tiers = Array.isArray(body?.tiers) ? body.tiers : [];
  const res = await db.run(
    `INSERT INTO packages (slug, name, type, badge, payout_label, payout_sub, daily_rate,
        fixed_amount, min_amount, max_amount, short_desc, features, popup_image, popup_note,
        sort_order, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    slug,
    String(body?.name).trim(),
    body?.type === "range" ? "range" : "fixed",
    String(body?.badge ?? "").trim() || "Fixed Lock",
    String(body?.payoutLabel ?? "").trim(),
    String(body?.payoutSub ?? "").trim(),
    body?.type === "fixed" ? Number(body?.dailyRate) : null,
    body?.type === "fixed" ? Number(body?.fixedAmount) : null,
    body?.type === "range" ? Number(body?.minAmount ?? 0) : null,
    body?.type === "range" && body?.maxAmount != null && body?.maxAmount !== "" ? Number(body?.maxAmount) : null,
    String(body?.shortDesc ?? "").trim(),
    JSON.stringify(Array.isArray(body?.features) ? body.features.map((x) => String(x)) : []),
    popup.value,
    String(body?.popupNote ?? "").trim(),
    Number(body?.sortOrder) || 0,
    body?.active === false ? 0 : 1,
    nowIso,
    nowIso
  );
  if (!res || res.changes !== 1) {
    return fail(500, "internal", "Could not create the package. Please try again.");
  }
  const created = await db.get("SELECT * FROM packages WHERE slug = ?", slug);
  await savePackageTiers(db, created.id, body?.type === "range" ? tiers : []);
  await audit(db, admin.adminId, "package_save", { packageId: created.id, slug, action: "create" });
  const out = packageRow(created, { includePopup: true });
  out.tiers = await tiersFor(db, created.id);
  return ok({ package: out });
}

/** PUT /api/admin/packages/:id — update every field. */
export async function handleAdminPackageUpdate({ db, id, body, admin }) {
  const existing = await db.get("SELECT * FROM packages WHERE id = ?", Number(id));
  if (!existing) return fail(404, "package_not_found", "Package not found.");

  const error = packagePayloadError(body);
  if (error) return fail(400, "package_invalid", error);

  const popup = validPopupImage(body?.popupImage);
  if (popup.error) return fail(400, "popup_invalid", popup.error);

  let slug = existing.slug;
  const wantedSlug = sanitizeSlug(body?.slug ?? existing.slug, existing.name);
  if (wantedSlug !== existing.slug) {
    const clash = await db.get("SELECT id FROM packages WHERE slug = ? AND id != ?", wantedSlug, existing.id);
    if (clash) return fail(400, "slug_taken", "That package URL key is already used.");
    slug = wantedSlug;
  }

  const nowIso = new Date().toISOString();
  const popupValue = popup.keep ? existing.popup_image : popup.value;
  await db.run(
    `UPDATE packages SET slug = ?, name = ?, type = ?, badge = ?, payout_label = ?, payout_sub = ?,
        daily_rate = ?, fixed_amount = ?, min_amount = ?, max_amount = ?, short_desc = ?,
        features = ?, popup_image = ?, popup_note = ?, sort_order = ?, active = ?, updated_at = ?
     WHERE id = ?`,
    slug,
    String(body?.name).trim(),
    body?.type === "range" ? "range" : "fixed",
    String(body?.badge ?? "").trim() || "Fixed Lock",
    String(body?.payoutLabel ?? "").trim(),
    String(body?.payoutSub ?? "").trim(),
    body?.type === "fixed" ? Number(body?.dailyRate) : null,
    body?.type === "fixed" ? Number(body?.fixedAmount) : null,
    body?.type === "range" ? Number(body?.minAmount ?? 0) : null,
    body?.type === "range" && body?.maxAmount != null && body?.maxAmount !== "" ? Number(body?.maxAmount) : null,
    String(body?.shortDesc ?? "").trim(),
    JSON.stringify(Array.isArray(body?.features) ? body.features.map((x) => String(x)) : []),
    popupValue,
    String(body?.popupNote ?? "").trim(),
    Number(body?.sortOrder) || 0,
    body?.active === false ? 0 : 1,
    nowIso,
    existing.id
  );
  if (body?.type === "range") {
    await savePackageTiers(db, existing.id, Array.isArray(body?.tiers) ? body.tiers : []);
  } else {
    await db.run("DELETE FROM package_tiers WHERE package_id = ?", existing.id);
  }
  await audit(db, admin.adminId, "package_save", { packageId: existing.id, slug, action: "update" });
  const updated = await db.get("SELECT * FROM packages WHERE id = ?", existing.id);
  const out = packageRow(updated, { includePopup: true });
  out.tiers = await tiersFor(db, updated.id);
  return ok({ package: out });
}

/** DELETE /api/admin/packages/:id */
export async function handleAdminPackageDelete({ db, id, admin }) {
  const existing = await db.get("SELECT * FROM packages WHERE id = ?", Number(id));
  if (!existing) return fail(404, "package_not_found", "Package not found.");
  const ordersRow = await db.get(
    "SELECT COUNT(*) AS c FROM fd_orders WHERE package_id = ? AND status = 'active'",
    existing.id
  );
  if (Number(ordersRow?.c ?? 0) > 0) {
    return fail(400, "package_in_use",
      "Members still hold active orders of this package. Deactivate it instead of deleting.");
  }
  await db.batch([
    { sql: "DELETE FROM package_tiers WHERE package_id = ?", params: [existing.id] },
    { sql: "DELETE FROM packages WHERE id = ?", params: [existing.id] },
  ]);
  await audit(db, admin.adminId, "package_save", { packageId: existing.id, slug: existing.slug, action: "delete" });
  return ok();
}
