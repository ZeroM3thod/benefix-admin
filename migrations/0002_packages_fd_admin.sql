-- BENEFIX — D1 / SQLite schema (migration 0002)
-- Packages (Fixed Deposit), FD orders, user status.
-- New file on purpose: migration 0001 is already applied on the remote D1
-- (safevault-db). Idempotent: safe to run against Cloudflare D1 and local dev.

-- ------------------------------------------------------------------
-- Fixed Deposit packages (admin-managed, two types)
--   type = 'fixed' : one fixed lock amount, daily payout (Learners)
--   type = 'range' : amount range + lock-duration tiers with own rates
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,                -- URL key, e.g. 'learners'
  name TEXT NOT NULL,                       -- 'Learners Fixed Deposit'
  type TEXT NOT NULL DEFAULT 'fixed',       -- 'fixed' | 'range'
  badge TEXT NOT NULL DEFAULT 'Fixed Lock', -- hero badge chip
  payout_label TEXT NOT NULL DEFAULT '',    -- hero rate line, e.g. '2.0% Daily'
  payout_sub TEXT NOT NULL DEFAULT '',      -- hero sub-line
  daily_rate REAL,                          -- fixed type: daily profit % (2.0)
  fixed_amount REAL,                        -- fixed type: the only allowed amount (500)
  min_amount REAL,                          -- range type: minimum lock (5000); 0 = none
  max_amount REAL,                          -- range type: maximum lock (200000); NULL/0 = unlimited
  short_desc TEXT NOT NULL DEFAULT '',      -- detail page description paragraph
  features TEXT NOT NULL DEFAULT '[]',      -- JSON array of Terms & Conditions bullet strings
  popup_image TEXT,                         -- confirmation popup photo (data URL) set by admin
  popup_note TEXT NOT NULL DEFAULT '',      -- extra line shown in the confirmation popup
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Lock-duration tiers for 'range' packages (profit % depends on the term).
-- rate is the DAILY profit percentage for that duration (e.g. 2 .. 4).
CREATE TABLE IF NOT EXISTS package_tiers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  package_id INTEGER NOT NULL,
  label TEXT NOT NULL,                      -- '7 Days', '15 Days', '3 Months', ...
  days INTEGER NOT NULL,                    -- 7, 15, 30, 90, 180, 365
  rate REAL NOT NULL,                       -- daily % for this term (2.0 .. 4.0)
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_tiers_pkg ON package_tiers(package_id, sort_order);

-- ------------------------------------------------------------------
-- FD orders created by Confirm & Lock (both package types)
-- All display values are snapshotted so later package edits never
-- change historical orders.
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS fd_orders (
  id TEXT PRIMARY KEY,                      -- 'FDR-XXXXXX' public order id
  user_id INTEGER NOT NULL,
  package_id INTEGER NOT NULL,
  package_name TEXT NOT NULL,               -- snapshot of packages.name
  package_slug TEXT NOT NULL,               -- snapshot of packages.slug
  amount REAL NOT NULL,
  daily_rate REAL NOT NULL,                 -- snapshot daily % (fixed rate or tier rate)
  tier_id INTEGER,                          -- NULL for the fixed (no-term) package
  tier_label TEXT,                          -- '30 Days' etc. (NULL for fixed)
  tier_days INTEGER,                        -- 0/NULL = open-ended daily payout
  start_at TEXT NOT NULL,                   -- ISO 8601
  maturity_at TEXT,                         -- ISO 8601, NULL = no maturity (Learners)
  status TEXT NOT NULL DEFAULT 'active',    -- active | matured | cancelled
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_fd_orders_user ON fd_orders(user_id, status, created_at);

-- ------------------------------------------------------------------
-- Member status controlled from the admin panel
--   'Active' | 'Hold' | 'Suspended'
--   Hold    : transactions + new FD locks blocked
--   Suspended: sign-in blocked
-- ------------------------------------------------------------------
ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'Active';

-- Admin panel sessions (separate cookie/scope from user sessions).
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,              -- sha256(token)
  admin_id TEXT NOT NULL DEFAULT 'root',
  expires_at INTEGER NOT NULL,              -- epoch ms
  created_at INTEGER NOT NULL               -- epoch ms
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_exp ON admin_sessions(expires_at);

-- Audit trail for admin actions (balance adjustments, package edits, ...).
CREATE TABLE IF NOT EXISTS admin_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id TEXT NOT NULL DEFAULT 'root',
  action TEXT NOT NULL,                     -- 'balance_adjust' | 'package_save' | ...
  detail TEXT,                              -- JSON details
  created_at TEXT NOT NULL                  -- ISO 8601
);

-- ------------------------------------------------------------------
-- Seed data — the two launch packages (edit every field from the admin
-- panel afterwards; Package Management module).
-- ------------------------------------------------------------------
INSERT INTO packages (slug, name, type, badge, payout_label, payout_sub, daily_rate,
                      fixed_amount, min_amount, max_amount, short_desc, features,
                      popup_note, sort_order, active, created_at, updated_at)
SELECT 'learners', 'Learners Fixed Deposit', 'fixed', 'Fixed Lock', '2.0% Daily',
       'Automated profit credited every 24 hours', 2.0, 500, NULL, NULL,
       'The starter plan of BENEFIX — one fixed lock amount with a flat daily profit, credited to the Fixed Profit wallet every 24 hours.',
       '["Learners Fixed Deposit is strictly set to a fixed lock amount of 500.00.","Profit is credited to the Fixed Profit Wallet every 24 hours from lock time.","Profit balance can be transferred into the Main Wallet for withdrawal.","Lock duration and unlock rules follow portal administration settings."]',
       'Your daily profit starts accruing from now. Manage this order anytime from My Orders.',
       1, 1, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM packages WHERE slug = 'learners');

INSERT INTO packages (slug, name, type, badge, payout_label, payout_sub, daily_rate,
                      fixed_amount, min_amount, max_amount, short_desc, features,
                      popup_note, sort_order, active, created_at, updated_at)
SELECT 'flexi-growth', 'Flexi Growth Deposit', 'range', 'Flexible Lock', '2.0% - 4.0% Daily',
       'Choose your lock amount and duration — longer terms earn higher daily profit', NULL, NULL, 5000, 200000,
       'Lock any amount from 5,000 up to 200,000 and pick a lock duration from 7 days to 1 year. The longer the term, the higher your daily profit rate.',
       '["Minimum lock amount is 5,000 and the maximum is 200,000.","Daily profit rate depends on the selected lock duration (7 days to 1 year).","Profit is credited to the Fixed Profit wallet every 24 hours.","The locked amount unlocks automatically on the maturity date."]',
       'Your term profit schedule is active. Manage this order anytime from My Orders.',
       2, 1, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM packages WHERE slug = 'flexi-growth');

INSERT INTO package_tiers (package_id, label, days, rate, sort_order)
SELECT p.id, t.label, t.days, t.rate, t.so FROM packages p,
  (SELECT '7 Days' AS label, 7 AS days, 2.0 AS rate, 1 AS so) t
WHERE p.slug = 'flexi-growth'
  AND NOT EXISTS (SELECT 1 FROM package_tiers pt JOIN packages p2 ON p2.id = pt.package_id
                  WHERE p2.slug = 'flexi-growth' AND pt.days = 7);
INSERT INTO package_tiers (package_id, label, days, rate, sort_order)
SELECT p.id, t.label, t.days, t.rate, t.so FROM packages p,
  (SELECT '15 Days' AS label, 15 AS days, 2.4 AS rate, 2 AS so) t
WHERE p.slug = 'flexi-growth'
  AND NOT EXISTS (SELECT 1 FROM package_tiers pt JOIN packages p2 ON p2.id = pt.package_id
                  WHERE p2.slug = 'flexi-growth' AND pt.days = 15);
INSERT INTO package_tiers (package_id, label, days, rate, sort_order)
SELECT p.id, t.label, t.days, t.rate, t.so FROM packages p,
  (SELECT '30 Days' AS label, 30 AS days, 2.8 AS rate, 3 AS so) t
WHERE p.slug = 'flexi-growth'
  AND NOT EXISTS (SELECT 1 FROM package_tiers pt JOIN packages p2 ON p2.id = pt.package_id
                  WHERE p2.slug = 'flexi-growth' AND pt.days = 30);
INSERT INTO package_tiers (package_id, label, days, rate, sort_order)
SELECT p.id, t.label, t.days, t.rate, t.so FROM packages p,
  (SELECT '3 Months' AS label, 90 AS days, 3.2 AS rate, 4 AS so) t
WHERE p.slug = 'flexi-growth'
  AND NOT EXISTS (SELECT 1 FROM package_tiers pt JOIN packages p2 ON p2.id = pt.package_id
                  WHERE p2.slug = 'flexi-growth' AND pt.days = 90);
INSERT INTO package_tiers (package_id, label, days, rate, sort_order)
SELECT p.id, t.label, t.days, t.rate, t.so FROM packages p,
  (SELECT '6 Months' AS label, 180 AS days, 3.6 AS rate, 5 AS so) t
WHERE p.slug = 'flexi-growth'
  AND NOT EXISTS (SELECT 1 FROM package_tiers pt JOIN packages p2 ON p2.id = pt.package_id
                  WHERE p2.slug = 'flexi-growth' AND pt.days = 180);
INSERT INTO package_tiers (package_id, label, days, rate, sort_order)
SELECT p.id, t.label, t.days, t.rate, t.so FROM packages p,
  (SELECT '1 Year' AS label, 365 AS days, 4.0 AS rate, 6 AS so) t
WHERE p.slug = 'flexi-growth'
  AND NOT EXISTS (SELECT 1 FROM package_tiers pt JOIN packages p2 ON p2.id = pt.package_id
                  WHERE p2.slug = 'flexi-growth' AND pt.days = 365);
