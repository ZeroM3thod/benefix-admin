-- SafeVault BD — D1 / SQLite schema (migration 0001)
-- Idempotent: safe to run against both Cloudflare D1 and the local dev SQLite.

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id TEXT NOT NULL UNIQUE,          -- 8-digit public ID (auto-created at signup, used as referral code)
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,               -- normalized: 01XXXXXXXXX (BD national format)
  password_hash TEXT NOT NULL,              -- pbkdf2$<iterations>$<salt_b64>$<hash_b64>
  avatar TEXT,                              -- small JPEG data URL (client-downscaled) or NULL
  referred_by INTEGER,                      -- users.id of the referrer (NULL for the FIRSTUSER account)
  main_balance REAL NOT NULL DEFAULT 0,
  fd_balance REAL NOT NULL DEFAULT 0,       -- Fixed Deposit profit wallet
  ref_balance REAL NOT NULL DEFAULT 0,      -- Refer Commission wallet
  created_at TEXT NOT NULL                  -- ISO 8601
);

CREATE TABLE IF NOT EXISTS otps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL,
  purpose TEXT NOT NULL,                    -- 'signup' | 'reset'
  code_hash TEXT NOT NULL,                  -- sha256(code + session secret)
  attempts INTEGER NOT NULL DEFAULT 0,      -- wrong verification attempts (max 5)
  expires_at INTEGER NOT NULL,              -- epoch ms
  created_at INTEGER NOT NULL               -- epoch ms
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,              -- sha256(session token)
  user_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,              -- epoch ms
  created_at INTEGER NOT NULL               -- epoch ms
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,                     -- e.g. otp_h:01712345678, signin_f_ip:1.2.3.4
  window_start INTEGER NOT NULL,            -- epoch ms of the current fixed window
  count INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,                      -- 6-digit numeric ID, e.g. 483920
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL,                       -- top_up | withdrawal | transfer_fd_to_main | transfer_ref_to_main | fd_profit | referral_commission
  amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed', -- completed | pending | failed
  meta TEXT,                                -- JSON details (from/to wallets, balances before/after, method, note)
  created_at TEXT NOT NULL                  -- ISO 8601
);

CREATE INDEX IF NOT EXISTS idx_tx_user ON transactions(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_otps_phone ON otps(phone, purpose);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
