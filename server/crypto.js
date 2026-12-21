/**
 * BENEFIX — shared crypto helpers (Cloudflare Workers + Node).
 * Uses only WebCrypto (available in workerd and Node >= 18), no Node APIs.
 */

const encoder = new TextEncoder();

function bytesToHex(bytes) {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

function bytesToBase64Url(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** sha256 hex of a string (optionally keyed with an extra pepper string). */
export async function sha256Hex(text, pepper = "") {
  const data = encoder.encode(text + pepper);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return bytesToHex(new Uint8Array(digest));
}

/** HMAC-SHA256, returned as base64url. */
export async function hmacBase64Url(text, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(text));
  return bytesToBase64Url(new Uint8Array(sig));
}

/** Constant-time string comparison (both hex, same length inputs). */
export function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const len = Math.max(a.length, b.length);
  let diff = a.length === b.length ? 0 : 1;
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** Random bytes -> hex. */
export function randomHex(byteLen) {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/** Random 6-digit numeric OTP (as string). */
export function randomOtp() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const view = new DataView(bytes.buffer);
  const n = view.getUint32(0) % 900000;
  return String(100000 + n);
}

/** Random 8-digit account ID (as string). */
export function randomAccountId() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const view = new DataView(bytes.buffer);
  return String(10000000 + (view.getUint32(0) % 90000000));
}

/** Random 6-digit transaction id (numeric string). */
export function randomTxnId() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const view = new DataView(bytes.buffer);
  return String(100000 + (view.getUint32(0) % 900000));
}

/** Random 6-character FD order suffix (unambiguous A-Z / 2-9), e.g. "CUZSXU". */
export function randomOrderId() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let out = "";
  for (const b of bytes) out += chars[b % chars.length];
  return out;
}

/**
 * PBKDF2-SHA256 password hashing.
 * Stored format: pbkdf2$<iterations>$<salt_b64>$<hash_b64>
 * The server secret is mixed into the salt as a pepper.
 */
export async function hashPassword(password, secret, iterations = 100000) {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  return pbkdf2Hash(password, bytesToBase64Url(saltBytes), secret, iterations);
}

async function pbkdf2Hash(password, saltB64, secret, iterations) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const salt = encoder.encode(saltB64 + ":" + secret);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256
  );
  const hashB64 = bytesToBase64Url(new Uint8Array(bits));
  return `pbkdf2$${iterations}$${saltB64}$${hashB64}`;
}

/** Verify a password against a stored pbkdf2$... hash. */
export async function verifyPassword(password, stored, secret) {
  try {
    const parts = String(stored).split("$");
    if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
    const iterations = parseInt(parts[1], 10);
    if (!Number.isFinite(iterations) || iterations < 1 || iterations > 2000000) return false;
    const computed = await pbkdf2Hash(password, parts[2], secret, iterations);
    return timingSafeEqual(computed, stored);
  } catch {
    return false;
  }
}

/** Signed, short-lived reset token: base64url(payload).hmac  */
export async function signResetToken(payload, secret, ttlMs) {
  const body = JSON.stringify({ ...payload, exp: Date.now() + ttlMs });
  const b64 = bytesToBase64Url(encoder.encode(body));
  const sig = await hmacBase64Url(b64, secret);
  return `${b64}.${sig}`;
}

/** Verify a reset token; returns the payload or null. */
export async function verifyResetToken(token, secret) {
  try {
    const [b64, sig] = String(token).split(".");
    if (!b64 || !sig) return null;
    const expected = await hmacBase64Url(b64, secret);
    if (!timingSafeEqual(sig, expected)) return null;
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(b64)));
    if (!payload || typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}
