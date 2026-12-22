-- BENEFIX — D1 / SQLite schema (migration 0003)
-- Full backend for every remaining module of both panels:
-- withdrawals, payout wallets, platform settings, salary ranks/applications,
-- cashback (recharge + package buying), support teams, events (banner upload),
-- and admin impersonation. New file on purpose: 0001 and 0002 are already
-- applied on the remote D1 (safevault-db). Idempotent where SQLite allows.

-- ------------------------------------------------------------------
-- Withdrawals (member payout requests; admin approves / rejects)
-- Balance is deducted when the request is created and refunded on rejection.
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS withdrawal_requests (
  id TEXT PRIMARY KEY,                      -- 'WDR-XXXXXX'
  user_id INTEGER NOT NULL,
  method TEXT NOT NULL,                     -- bKash | Nagad | Bank Card
  account_name TEXT NOT NULL DEFAULT '',    -- wallet holder name
  account_number TEXT NOT NULL,
  requested_amount REAL NOT NULL,
  fee_deducted REAL NOT NULL DEFAULT 0,
  net_payable REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',   -- Pending | Approved | Rejected
  admin_note TEXT,
  created_at TEXT NOT NULL,                 -- ISO 8601
  processed_at TEXT                         -- ISO 8601
);

CREATE INDEX IF NOT EXISTS idx_wdr_user ON withdrawal_requests(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_wdr_status ON withdrawal_requests(status, created_at);

-- Member saved payout wallets (withdrawal page "saved wallets")
CREATE TABLE IF NOT EXISTS payout_wallets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,                       -- account holder name
  method TEXT NOT NULL,                     -- bKash | Nagad | Bank Card
  number TEXT NOT NULL,                     -- full account/wallet number
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pw_user ON payout_wallets(user_id);

-- ------------------------------------------------------------------
-- Platform settings (single rows, id = 1) — edited from the admin panel
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS withdraw_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  min_limit REAL NOT NULL DEFAULT 500,
  fee_percent REAL NOT NULL DEFAULT 0,
  start_time TEXT NOT NULL DEFAULT '09:00', -- HH:MM window start
  end_time TEXT NOT NULL DEFAULT '21:00',   -- HH:MM window end
  active_days TEXT NOT NULL DEFAULT '["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]', -- JSON array
  manual_withdraw_enabled INTEGER NOT NULL DEFAULT 1,
  schedule_days_label TEXT NOT NULL DEFAULT 'Daily (7 Days a Week)',
  allowed_hours_label TEXT NOT NULL DEFAULT '12:00 PM - 2:00 PM',
  poster_lock_seconds INTEGER NOT NULL DEFAULT 3,
  updated_at TEXT
);

INSERT INTO withdraw_settings (id, updated_at) SELECT 1, datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM withdraw_settings WHERE id = 1);

CREATE TABLE IF NOT EXISTS refer_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  level1 REAL NOT NULL DEFAULT 8,
  level2 REAL NOT NULL DEFAULT 3,
  level3 REAL NOT NULL DEFAULT 1,
  updated_at TEXT
);

INSERT INTO refer_settings (id, updated_at) SELECT 1, datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM refer_settings WHERE id = 1);

-- ------------------------------------------------------------------
-- Salary ranks + member applications (cash reward / monthly salary)
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS salary_ranks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  target_deposit REAL NOT NULL,             -- level-1 team deposit needed
  cash_reward REAL NOT NULL,
  monthly_salary REAL NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT,
  updated_at TEXT
);

INSERT INTO salary_ranks (name, target_deposit, cash_reward, monthly_salary, sort_order, active, created_at, updated_at)
SELECT 'Keystone', 5000, 500, 500, 1, 1, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM salary_ranks WHERE name = 'Keystone');
INSERT INTO salary_ranks (name, target_deposit, cash_reward, monthly_salary, sort_order, active, created_at, updated_at)
SELECT 'Sentinel', 20000, 2500, 2000, 2, 1, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM salary_ranks WHERE name = 'Sentinel');
INSERT INTO salary_ranks (name, target_deposit, cash_reward, monthly_salary, sort_order, active, created_at, updated_at)
SELECT 'Sovereign', 50000, 7000, 5000, 3, 1, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM salary_ranks WHERE name = 'Sovereign');

CREATE TABLE IF NOT EXISTS salary_applications (
  id TEXT PRIMARY KEY,                      -- 'CRA-XXXXXX' (reward) / 'MSA-XXXXXX' (salary)
  user_id INTEGER NOT NULL,
  rank_id INTEGER NOT NULL,
  rank_name TEXT NOT NULL,                  -- snapshot
  app_type TEXT NOT NULL,                   -- 'reward' | 'salary'
  amount REAL NOT NULL,                     -- snapshot of cash_reward / monthly_salary
  full_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  receive_via TEXT NOT NULL,                -- bKash | Nagad | Bank transfer
  account_number TEXT NOT NULL,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'Pending',   -- Pending | Approved | Rejected
  admin_note TEXT,
  created_at TEXT NOT NULL,
  processed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_salapp_user ON salary_applications(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_salapp_status ON salary_applications(status, created_at);

-- ------------------------------------------------------------------
-- Cashback: admin-editable rules + payments (unread drives the member popup)
--   key 'recharge' -> Member Recharge Cashback (credited from the admin
--                     Cashback module; auto-hook ready for a real gateway)
--   key 'package'  -> Package Buying Cashback (auto-credited on every
--                     successful Confirm & Lock)
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cashback_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,                 -- 'recharge' | 'package'
  label TEXT NOT NULL,
  percent REAL NOT NULL DEFAULT 0,
  min_amount REAL NOT NULL DEFAULT 0,
  max_cashback REAL NOT NULL DEFAULT 0,     -- 0 = no cap
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT
);

INSERT INTO cashback_rules (key, label, percent, min_amount, max_cashback, active, updated_at)
SELECT 'recharge', 'Member Recharge Cashback', 1.0, 500, 500, 1, datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM cashback_rules WHERE key = 'recharge');
INSERT INTO cashback_rules (key, label, percent, min_amount, max_cashback, active, updated_at)
SELECT 'package', 'Package Buying Cashback', 2.0, 500, 1000, 1, datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM cashback_rules WHERE key = 'package');
INSERT INTO cashback_rules (key, label, percent, min_amount, max_cashback, active, updated_at)
SELECT 'upline', 'Upline Cashback', 0, 0, 0, 1, datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM cashback_rules WHERE key = 'upline');

CREATE TABLE IF NOT EXISTS cashback_payments (
  id TEXT PRIMARY KEY,                      -- 'CB-XXXXXX'
  user_id INTEGER NOT NULL,
  rule_key TEXT NOT NULL,                   -- 'recharge' | 'package' | 'manual'
  type_label TEXT NOT NULL,                 -- display snapshot
  amount REAL NOT NULL,
  source TEXT,                              -- order id / txn id / admin note
  read INTEGER NOT NULL DEFAULT 0,          -- 0 = member popup pending
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cb_user ON cashback_payments(user_id, created_at);

-- ------------------------------------------------------------------
-- Support (config + teams) — support-chat page + admin team management
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS support_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  official_title TEXT NOT NULL DEFAULT 'BENEFIX Official',
  official_btn_text TEXT NOT NULL DEFAULT 'Join channel',
  official_url TEXT NOT NULL DEFAULT 'https://t.me/BENEFIX_Official',
  updated_at TEXT
);

INSERT INTO support_config (id, updated_at) SELECT 1, datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM support_config WHERE id = 1);

CREATE TABLE IF NOT EXISTS support_agents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  contact TEXT NOT NULL,                    -- full URL, e.g. https://t.me/SV_WithdrawDesk
  hours TEXT NOT NULL DEFAULT '24/7 Live Desk',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT,
  updated_at TEXT
);

INSERT INTO support_agents (name, role, contact, hours, sort_order, active, created_at, updated_at)
SELECT 'Withdrawal Manager', 'Payout & Bank Clearance', 'https://t.me/SV_WithdrawDesk', '09:00 AM - 10:00 PM', 1, 1, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM support_agents WHERE name = 'Withdrawal Manager');
INSERT INTO support_agents (name, role, contact, hours, sort_order, active, created_at, updated_at)
SELECT 'Recharge Manager', 'bKash / Nagad Deposit Help', 'https://t.me/SV_DepositDesk', '24/7 Live Desk', 2, 1, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM support_agents WHERE name = 'Recharge Manager');
INSERT INTO support_agents (name, role, contact, hours, sort_order, active, created_at, updated_at)
SELECT 'Social Service', 'Community & Event Queries', 'https://facebook.com/benefixbd', '10:00 AM - 08:00 PM', 3, 1, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM support_agents WHERE name = 'Social Service');
INSERT INTO support_agents (name, role, contact, hours, sort_order, active, created_at, updated_at)
SELECT 'Team Service', 'Rank, Salary & Leader Care', 'https://t.me/SV_TeamLeaders', '10:00 AM - 09:00 PM', 4, 1, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM support_agents WHERE name = 'Team Service');

-- ------------------------------------------------------------------
-- Events & circulars — banner image upload from the admin Event form
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  circular_code TEXT NOT NULL DEFAULT '',   -- e.g. 'CIR-2026-05'
  start_date TEXT NOT NULL,                 -- ISO date (YYYY-MM-DD)
  status TEXT NOT NULL DEFAULT 'Ongoing',   -- Ongoing | Upcoming | Ended
  banner_preset TEXT NOT NULL DEFAULT 'navy-blue',
  banner_image TEXT,                        -- data URL uploaded from admin (NULL = preset)
  box1_label TEXT NOT NULL DEFAULT '',
  box1_value TEXT NOT NULL DEFAULT '',
  box2_label TEXT NOT NULL DEFAULT '',
  box2_value TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT,
  updated_at TEXT
);

INSERT INTO events (title, description, circular_code, start_date, status, banner_preset,
                    box1_label, box1_value, box2_label, box2_value, sort_order, active, created_at, updated_at)
SELECT 'Year-End Recharge & Upline Booster',
       'Every new verified deposit above 2,000 BDT unlocks instant recharge cashback for the member and an instant upline bonus.',
       'CIR-2026-05', '2026-12-15', 'Ongoing', 'navy-blue',
       'New Member Bonus', '100 BDT', 'Upline Reward', '120 BDT', 1, 1, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM events WHERE circular_code = 'CIR-2026-05');
INSERT INTO events (title, description, circular_code, start_date, status, banner_preset,
                    box1_label, box1_value, box2_label, box2_value, sort_order, active, created_at, updated_at)
SELECT 'Winter Sovereign FDR Festival',
       'Lock any Fixed Deposit during December to enjoy boosted maturity yield and priority salary rank qualification.',
       'CIR-2026-04', '2026-12-01', 'Ongoing', 'emerald-fintech',
       'FDR Yield Boost', '+4% Extra', 'Min Lock Plan', '10,000 BDT', 2, 1, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM events WHERE circular_code = 'CIR-2026-04');
INSERT INTO events (title, description, circular_code, start_date, status, banner_preset,
                    box1_label, box1_value, box2_label, box2_value, sort_order, active, created_at, updated_at)
SELECT 'Autumn Team Expansion Drive',
       'Special referral milestone campaign for Level-1 team leaders achieving 10 active members.',
       'CIR-2026-01', '2026-10-01', 'Ended', 'indigo-gold',
       'Leader Grant', '1,500 BDT', 'Target Recruits', '10 Active', 3, 1, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM events WHERE circular_code = 'CIR-2026-01');

-- ------------------------------------------------------------------
-- Admin impersonation ("View as Login") — one-time token, cross-domain:
-- admin project mints a token, the USER site claims it and issues a real
-- user session. Tokens are hashed, single-use and expire in 60 seconds.
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS impersonation_tokens (
  token_hash TEXT PRIMARY KEY,              -- sha256(token)
  user_id INTEGER NOT NULL,
  admin_id TEXT NOT NULL DEFAULT 'root',
  expires_at INTEGER NOT NULL,              -- epoch ms
  used_at INTEGER,                          -- epoch ms when claimed (NULL = unused)
  created_at INTEGER NOT NULL               -- epoch ms
);

-- Sessions gain an impersonation flag (ALTER is skipped gracefully by the
-- dev migration runner when the column already exists; D1 applies it once).
ALTER TABLE sessions ADD COLUMN impersonated INTEGER NOT NULL DEFAULT 0;
