/**
 * BENEFIX — module handlers part 2 (withdrawals, salary, cashback, support,
 * events, team, impersonation). Reuses the shared helpers from logic.js so
 * both files stay one consistent backend (same logic, same database).
 */
import {
  ok,
  fail,
  hitRate,
  LIMITS,
  HOUR,
  sessionCookie,
  publicUser,
  audit,
  USERS_LIST_SQL,
} from "./logic.js";
import { sha256Hex, randomHex, randomTxnId, randomOrderId } from "./crypto.js";


/* ================================================================== */
/* Module: Withdrawals (member payout requests)                        */
/* ================================================================== */

function withdrawSettingsRow(row) {
  let days = [];
  try {
    days = JSON.parse(String(row.active_days ?? "[]"));
  } catch {
    days = [];
  }
  return {
    minLimit: Number(row.min_limit),
    feePercent: Number(row.fee_percent),
    startTime: String(row.start_time),
    endTime: String(row.end_time),
    activeDays: days,
    manualWithdrawEnabled: Number(row.manual_withdraw_enabled) === 1,
    scheduleDaysLabel: String(row.schedule_days_label ?? ""),
    allowedHoursLabel: String(row.allowed_hours_label ?? ""),
    posterLockSeconds: Number(row.poster_lock_seconds ?? 3),
  };
}

async function getWithdrawSettings(db) {
  const row = await db.get("SELECT * FROM withdraw_settings WHERE id = 1");
  if (!row) return withdrawSettingsRow({ min_limit: 500, fee_percent: 0, start_time: "09:00", end_time: "21:00", active_days: "[]", manual_withdraw_enabled: 1 });
  return withdrawSettingsRow(row);
}

function withdrawalRow(row) {
  return {
    id: row.id,
    userId: Number(row.user_id),
    method: row.method,
    accountName: row.account_name || "",
    accountNumber: row.account_number,
    requestedAmount: Number(row.requested_amount),
    feeDeducted: Number(row.fee_deducted ?? 0),
    netPayable: Number(row.net_payable),
    status: row.status,
    adminNote: row.admin_note || "",
    createdAt: row.created_at,
    processedAt: row.processed_at,
    userName: row.user_name,
    userPhone: row.user_phone,
    userAccount: row.user_account,
  };
}

/** GET /api/withdraw/config (auth) — settings + saved wallets + my requests. */
export async function handleWithdrawConfig({ db, session }) {
  const settings = await getWithdrawSettings(db);
  const wallets = await db.all(
    "SELECT * FROM payout_wallets WHERE user_id = ? ORDER BY id",
    session.id
  );
  const requests = await db.all(
    "SELECT * FROM withdrawal_requests WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 20",
    session.id
  );
  return ok({
    settings,
    wallets: wallets.map((w) => ({
      id: Number(w.id),
      name: w.name,
      method: w.method,
      number: w.number,
    })),
    requests: requests.map(withdrawalRow),
  });
}

/**
 * POST /api/withdraw/request
 * { method, accountName, accountNumber, amount }
 * Deducts the requested amount immediately (fee is deducted on payout —
 * net = amount - fee%); refunds on admin rejection.
 */
export async function handleWithdrawRequest({ db, cfg, session, body }) {
  const method = String(body?.method ?? "").trim();
  const accountName = String(body?.accountName ?? "").trim();
  const accountNumber = String(body?.accountNumber ?? "").trim();
  const amount = Number(body?.amount);
  if (!method) return fail(400, "method_required", "Select a withdrawal method.");
  if (accountNumber.length < 5) return fail(400, "account_invalid", "Enter a valid account number.");
  if (!Number.isFinite(amount) || amount <= 0) return fail(400, "invalid_amount", "Enter a valid amount.");

  const settings = await getWithdrawSettings(db);
  if (!settings.manualWithdrawEnabled) {
    return fail(400, "withdraw_disabled", "Withdrawals are temporarily disabled by the admin.");
  }
  if (amount < settings.minLimit) {
    return fail(400, "amount_min", `Minimum withdrawal amount is ${settings.minLimit.toFixed(2)}.`);
  }
  const rounded = Math.round(amount * 100) / 100;
  const fee = Math.round(rounded * settings.feePercent) / 100;
  const net = Math.round((rounded - fee) * 100) / 100;

  /* Schedule window: active day + HH:MM..HH:MM (admin configured). */
  const now = new Date();
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const today = dayNames[now.getDay()];
  if (settings.activeDays.length > 0 && !settings.activeDays.includes(today)) {
    return fail(400, "schedule_closed", "Today is not a withdrawal day. Please try again on the next active day.");
  }
  const minutes = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = settings.startTime.split(":").map((x) => parseInt(x, 10) || 0);
  const [eh, em] = settings.endTime.split(":").map((x) => parseInt(x, 10) || 0);
  if (!(minutes >= sh * 60 + sm && minutes <= eh * 60 + em)) {
    return fail(400, "schedule_window",
      `Withdrawals are open ${settings.startTime} - ${settings.endTime} only.`);
  }

  const rl = await hitRate(db, `wdr_u:${session.id}`, LIMITS.withdrawPerUserPerHour, HOUR);
  if (!rl.allowed) {
    return fail(429, "rate_limited", "Too many withdrawal attempts. Please try again later.",
      { retryAfterSec: rl.retryAfterSec });
  }

  const user = await db.get("SELECT * FROM users WHERE id = ?", session.id);
  if (!user) return fail(401, "unauthorized", "Please sign in to continue.");
  const status = String(user.status ?? "Active");
  if (status === "Suspended") {
    return fail(403, "account_suspended", "Your account has been suspended. Please contact support.");
  }
  if (status === "Hold") {
    return fail(403, "account_hold", "Your account is on hold — withdrawals are temporarily disabled.");
  }

  /* Race-safe deduction from the Main wallet. */
  const updated = await db.run(
    "UPDATE users SET main_balance = main_balance - ? WHERE id = ? AND main_balance >= ?",
    rounded, session.id, rounded
  );
  if (!updated || updated.changes === 0) {
    return fail(400, "insufficient_balance", "Insufficient Main Wallet balance for this withdrawal.");
  }
  const fresh = await db.get(
    "SELECT main_balance, fd_balance, ref_balance FROM users WHERE id = ?", session.id
  );
  const after = {
    main: Number(fresh.main_balance),
    fd: Number(fresh.fd_balance),
    ref: Number(fresh.ref_balance),
  };

  const wdrId = "WDR-" + randomOrderId();
  const nowIso = new Date().toISOString();
  await db.run(
    `INSERT INTO withdrawal_requests (id, user_id, method, account_name, account_number,
        requested_amount, fee_deducted, net_payable, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`,
    wdrId, session.id, method, accountName, accountNumber, rounded, fee, net, nowIso
  );
  const txnId = randomTxnId();
  await db.run(
    `INSERT INTO transactions (id, user_id, type, amount, status, meta, created_at)
     VALUES (?, ?, 'withdrawal', ?, 'pending', ?, ?)`,
    txnId, session.id, rounded,
    JSON.stringify({
      method, accountNumber, fee, net, requestId: wdrId,
      mainBefore: after.main + rounded, mainAfter: after.main,
    }),
    nowIso
  );

  return ok({
    request: {
      id: wdrId,
      method,
      accountNumber,
      requestedAmount: rounded,
      feeDeducted: fee,
      netPayable: net,
      status: "Pending",
      createdAt: nowIso,
    },
    wallets: after,
  });
}

/** POST /api/withdraw/wallets  { name, method, number } — save a payout wallet. */
export async function handleWithdrawWalletAdd({ db, session, body }) {
  const name = String(body?.name ?? "").trim();
  const method = String(body?.method ?? "").trim();
  const number = String(body?.number ?? "").trim();
  if (name.length < 2) return fail(400, "name_required", "Enter the account holder name.");
  if (!method) return fail(400, "method_required", "Select a method.");
  if (number.length < 5) return fail(400, "number_invalid", "Enter a valid account number.");
  const countRow = await db.get(
    "SELECT COUNT(*) AS c FROM payout_wallets WHERE user_id = ?", session.id
  );
  if (Number(countRow?.c ?? 0) >= LIMITS.walletMaxPerUser) {
    return fail(400, "wallet_limit", `You can save up to ${LIMITS.walletMaxPerUser} payout wallets.`);
  }
  const res = await db.run(
    "INSERT INTO payout_wallets (user_id, name, method, number, created_at) VALUES (?, ?, ?, ?, ?)",
    session.id, name, method, number, new Date().toISOString()
  );
  if (!res || res.changes !== 1) return fail(500, "internal", "Could not save the wallet. Please try again.");
  const created = await db.get(
    "SELECT * FROM payout_wallets WHERE user_id = ? ORDER BY id DESC LIMIT 1", session.id
  );
  return ok({
    wallet: { id: Number(created.id), name: created.name, method: created.method, number: created.number },
  });
}

/** DELETE /api/withdraw/wallets/:id */
export async function handleWithdrawWalletDelete({ db, session, id }) {
  const removed = await db.run(
    "DELETE FROM payout_wallets WHERE id = ? AND user_id = ?",
    Number(id), session.id
  );
  if (!removed || removed.changes === 0) return fail(404, "wallet_not_found", "Wallet not found.");
  return ok();
}

/* ================================================================== */
/* Module: Salary ranks + applications                                 */
/* ================================================================== */

function salaryRankRow(row) {
  return {
    id: Number(row.id),
    name: row.name,
    targetDeposit: Number(row.target_deposit),
    cashReward: Number(row.cash_reward),
    monthlySalary: Number(row.monthly_salary),
    sortOrder: Number(row.sort_order) || 0,
    active: Number(row.active) === 1,
  };
}

/** GET /api/salary (auth) — ranks + my level-1 deposit progress + my apps. */
export async function handleSalaryInfo({ db, session }) {
  const ranks = (await db.all(
    "SELECT * FROM salary_ranks WHERE active = 1 ORDER BY sort_order, target_deposit"
  )).map(salaryRankRow);

  /* "Only deposits from members you invited directly are counted." */
  const l1Row = await db.get(
    `SELECT COALESCE(SUM(t.amount), 0) AS total
     FROM transactions t JOIN users u ON u.id = t.user_id
     WHERE u.referred_by = ? AND t.type = 'top_up' AND t.status = 'completed'`,
    session.id
  );
  const firstLevelDeposit = Number(l1Row?.total ?? 0);

  const apps = (await db.all(
    "SELECT * FROM salary_applications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50",
    session.id
  )).map((r) => ({
    id: r.id,
    rankId: Number(r.rank_id),
    rankName: r.rank_name,
    appType: r.app_type,
    amount: Number(r.amount),
    fullName: r.full_name,
    mobile: r.mobile,
    receiveVia: r.receive_via,
    accountNumber: r.account_number,
    note: r.note || "",
    status: r.status,
    createdAt: r.created_at,
    processedAt: r.processed_at,
  }));

  return ok({ ranks, firstLevelDeposit, apps });
}

/** POST /api/salary/apply { appType, rankId, fullName, mobile, receiveVia, accountNumber, note } */
export async function handleSalaryApply({ db, session, body }) {
  const appType = body?.appType === "reward" ? "reward" : body?.appType === "salary" ? "salary" : null;
  const fullName = String(body?.fullName ?? "").trim();
  const mobile = String(body?.mobile ?? "").trim().replace(/[\s-]/g, "");
  const receiveVia = String(body?.receiveVia ?? "").trim();
  const accountNumber = String(body?.accountNumber ?? "").trim();
  const note = String(body?.note ?? "").trim().slice(0, 300);
  const rankId = Number(body?.rankId);

  if (!appType) return fail(400, "type_invalid", "Choose cash reward or monthly salary.");
  if (fullName.length < 3) return fail(400, "name_invalid", "Enter your full name.");
  if (!/^01\d{9}$/.test(mobile)) return fail(400, "mobile_invalid", "Enter a valid 11-digit mobile number.");
  if (!receiveVia) return fail(400, "method_required", "Select how you want to receive it.");
  if (accountNumber.length < 5) return fail(400, "account_invalid", "Enter your account number.");

  const rl = await hitRate(db, `salapp_u:${session.id}`, LIMITS.salaryApplyPerUserPerHour, HOUR);
  if (!rl.allowed) {
    return fail(429, "rate_limited", "Too many applications. Please try again later.",
      { retryAfterSec: rl.retryAfterSec });
  }

  const rank = await db.get(
    "SELECT * FROM salary_ranks WHERE id = ? AND active = 1", rankId
  );
  if (!rank) return fail(404, "rank_not_found", "This rank does not exist.");

  const l1Row = await db.get(
    `SELECT COALESCE(SUM(t.amount), 0) AS total
     FROM transactions t JOIN users u ON u.id = t.user_id
     WHERE u.referred_by = ? AND t.type = 'top_up' AND t.status = 'completed'`,
    session.id
  );
  const firstLevelDeposit = Number(l1Row?.total ?? 0);
  if (firstLevelDeposit < Number(rank.target_deposit)) {
    return fail(400, "rank_locked", "This rank is still locked — your level-1 team deposit target is not reached yet.");
  }

  if (appType === "reward") {
    const existing = await db.get(
      `SELECT id FROM salary_applications
       WHERE user_id = ? AND rank_id = ? AND app_type = 'reward' AND status != 'Rejected'`,
      session.id, rank.id
    );
    if (existing) {
      return fail(400, "already_claimed", "Each cash reward can be claimed once.");
    }
  } else {
    const month = new Date().toISOString().slice(0, 7);
    const existing = await db.get(
      `SELECT id FROM salary_applications
       WHERE user_id = ? AND rank_id = ? AND app_type = 'salary'
         AND status != 'Rejected' AND substr(created_at, 1, 7) = ?`,
      session.id, rank.id, month
    );
    if (existing) {
      return fail(400, "already_applied", "Monthly salary can be applied for once every month.");
    }
  }

  const prefix = appType === "reward" ? "CRA" : "MSA";
  let appId = `${prefix}-` + randomOrderId();
  for (let i = 0; i < 5; i++) {
    const clash = await db.get("SELECT id FROM salary_applications WHERE id = ?", appId);
    if (!clash) break;
    appId = `${prefix}-` + randomOrderId();
  }
  const amount = appType === "reward" ? Number(rank.cash_reward) : Number(rank.monthly_salary);
  const nowIso = new Date().toISOString();
  await db.run(
    `INSERT INTO salary_applications (id, user_id, rank_id, rank_name, app_type, amount,
        full_name, mobile, receive_via, account_number, note, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`,
    appId, session.id, rank.id, rank.name, appType, amount,
    fullName, mobile, receiveVia, accountNumber, note, nowIso
  );
  return ok({
    application: {
      id: appId, rankId: rank.id, rankName: rank.name, appType, amount,
      status: "Pending", createdAt: nowIso,
    },
  });
}

/* ================================================================== */
/* Module: Events & circulars (public list for the member app)         */
/* ================================================================== */

function eventRow(row, { includeBanner = true } = {}) {
  return {
    id: Number(row.id),
    title: row.title,
    description: row.description || "",
    circularCode: row.circular_code || "",
    startDate: row.start_date,
    status: row.status,
    bannerPreset: row.banner_preset || "navy-blue",
    bannerImage: includeBanner ? (row.banner_image || null) : undefined,
    box1Label: row.box1_label || "",
    box1Value: row.box1_value || "",
    box2Label: row.box2_label || "",
    box2Value: row.box2_value || "",
    sortOrder: Number(row.sort_order) || 0,
    active: Number(row.active) === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** GET /api/events — active events for the member Events & Circulars page. */
export async function handleEventsList({ db }) {
  const rows = await db.all(
    "SELECT * FROM events WHERE active = 1 ORDER BY sort_order, id DESC"
  );
  return ok({ items: rows.map((r) => eventRow(r)) });
}

/* ================================================================== */
/* Module: Support (official config + teams)                           */
/* ================================================================== */

/** GET /api/support — official channel + active support teams. */
export async function handleSupportInfo({ db }) {
  const cfgRow = await db.get("SELECT * FROM support_config WHERE id = 1");
  const agents = await db.all(
    "SELECT * FROM support_agents WHERE active = 1 ORDER BY sort_order, id"
  );
  return ok({
    official: cfgRow
      ? {
          title: cfgRow.official_title,
          btnText: cfgRow.official_btn_text,
          url: cfgRow.official_url,
        }
      : { title: "BENEFIX Official", btnText: "Join channel", url: "https://t.me/BENEFIX_Official" },
    teams: agents.map((a) => ({
      id: Number(a.id),
      name: a.name,
      role: a.role,
      contact: a.contact,
      hours: a.hours,
    })),
  });
}

/* ================================================================== */
/* Module: Team (members page — real level 1 + 2 downline)             */
/* ================================================================== */

function teamMemberRow(row) {
  return {
    id: Number(row.id),
    accountId: row.account_id,
    name: row.name,
    active: String(row.status ?? "Active") === "Active",
    balance: (Number(row.main_balance) || 0) + (Number(row.fd_balance) || 0) + (Number(row.ref_balance) || 0),
    deposit: Number(row.total_deposit ?? 0),
  };
}

/** GET /api/team (auth) — my level-1/2/3 members + commission rates. */
export async function handleTeamInfo({ db, session }) {
  const level1 = await db.all(
    `${USERS_LIST_SQL} WHERE u.referred_by = ? ORDER BY u.id DESC LIMIT 100`,
    session.id
  );
  const l1Ids = level1.map((r) => Number(r.id));
  let level2 = [];
  let level3 = [];
  if (l1Ids.length > 0) {
    const ph1 = l1Ids.map(() => "?").join(",");
    level2 = await db.all(
      `${USERS_LIST_SQL} WHERE u.referred_by IN (${ph1}) ORDER BY u.id DESC LIMIT 200`,
      ...l1Ids
    );
    const l2Ids = level2.map((r) => Number(r.id));
    if (l2Ids.length > 0) {
      const ph2 = l2Ids.map(() => "?").join(",");
      level3 = await db.all(
        `${USERS_LIST_SQL} WHERE u.referred_by IN (${ph2}) ORDER BY u.id DESC LIMIT 300`,
        ...l2Ids
      );
    }
  }
  const rates = await db.get("SELECT * FROM refer_settings WHERE id = 1");
  return ok({
    level1: level1.map(teamMemberRow),
    level2: level2.map(teamMemberRow),
    level3: level3.map(teamMemberRow),
    rates: rates
      ? { level1: Number(rates.level1), level2: Number(rates.level2), level3: Number(rates.level3) }
      : { level1: 8, level2: 3, level3: 1 },
  });
}

/* ================================================================== */
/* Module: Cashback (member popup read flag)                           */
/* ================================================================== */

/** POST /api/cashback/read  { id } — mark the popup as seen. */
export async function handleCashbackRead({ db, session, body }) {
  const id = String(body?.id ?? "");
  if (!id) return fail(400, "id_required", "Missing cashback id.");
  await db.run(
    "UPDATE cashback_payments SET read = 1 WHERE id = ? AND user_id = ?",
    id, session.id
  );
  return ok();
}

/* ================================================================== */
/* Module: Impersonation ("View as Login" — one-time token claim)      */
/* ================================================================== */

/** POST /api/impersonate/claim  { token } — public, called on the USER site. */
export async function handleImpersonateClaim({ db, cfg, body }) {
  const token = String(body?.token ?? "").trim();
  if (!token) return fail(400, "token_required", "Missing impersonation token.");
  const tokenHash = await sha256Hex(token);
  const row = await db.get("SELECT * FROM impersonation_tokens WHERE token_hash = ?", tokenHash);
  if (!row) return fail(400, "token_invalid", "This impersonation link is not valid.");
  if (row.used_at) return fail(400, "token_used", "This impersonation link was already used.");
  if (Number(row.expires_at) < Date.now()) {
    return fail(400, "token_expired", "This impersonation link has expired. Please try again from the admin panel.");
  }
  const user = await db.get("SELECT * FROM users WHERE id = ?", Number(row.user_id));
  if (!user) return fail(404, "user_not_found", "Member not found.");
  if (String(user.status ?? "Active") === "Suspended") {
    return fail(403, "account_suspended", "This member account is suspended.");
  }

  await db.run(
    "UPDATE impersonation_tokens SET used_at = ? WHERE token_hash = ?",
    Date.now(), tokenHash
  );
  const token2 = randomHex(32);
  const tokenHash2 = await sha256Hex(token2);
  const now = Date.now();
  await db.run(
    `INSERT INTO sessions (token_hash, user_id, expires_at, created_at, impersonated)
     VALUES (?, ?, ?, ?, 1)`,
    tokenHash2, user.id, now + LIMITS.sessionTtlMs, now
  );
  await audit(db, row.admin_id, "impersonate", { userId: user.id, accountId: user.account_id });
  return ok(
    {
      user: publicUser(user),
      adminUrl: String(cfg.adminSiteUrl ?? "http://localhost:3001"),
    },
    { "Set-Cookie": sessionCookie(token2, cfg.secure, Math.floor(LIMITS.sessionTtlMs / 1000)) }
  );
}

/* ================================================================== */
/* ADMIN: Withdrawals                                                  */
/* ================================================================== */

/** GET /api/admin/withdrawals?status=&limit= */
export async function handleAdminWithdrawals({ db, url }) {
  const status = String(url.searchParams.get("status") ?? "").trim();
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "200", 10) || 200, 1), 500);
  let rows;
  if (status === "Pending" || status === "Approved" || status === "Rejected") {
    rows = await db.all(
      `SELECT w.*, u.name AS user_name, u.phone AS user_phone, u.account_id AS user_account
       FROM withdrawal_requests w JOIN users u ON u.id = w.user_id
       WHERE w.status = ? ORDER BY w.created_at DESC, w.id DESC LIMIT ?`,
      status, limit
    );
  } else {
    rows = await db.all(
      `SELECT w.*, u.name AS user_name, u.phone AS user_phone, u.account_id AS user_account
       FROM withdrawal_requests w JOIN users u ON u.id = w.user_id
       ORDER BY w.created_at DESC, w.id DESC LIMIT ?`,
      limit
    );
  }
  return ok({ items: rows.map(withdrawalRow) });
}

/**
 * POST /api/admin/withdrawals/:id  { action: 'approve' | 'reject', note }
 * approve → the pending ledger row completes (balance was already deducted).
 * reject  → refund the requested amount back to the member's Main wallet.
 */
export async function handleAdminWithdrawalAction({ db, id, body, admin }) {
  const action = String(body?.action ?? "");
  const note = String(body?.note ?? "").trim().slice(0, 300);
  if (action !== "approve" && action !== "reject") {
    return fail(400, "action_invalid", "Invalid action.");
  }
  const req = await db.get("SELECT * FROM withdrawal_requests WHERE id = ?", String(id));
  if (!req) return fail(404, "request_not_found", "Withdrawal request not found.");
  if (req.status !== "Pending") {
    return fail(400, "already_processed", "This request was already processed.");
  }
  const nowIso = new Date().toISOString();

  if (action === "approve") {
    await db.run(
      "UPDATE withdrawal_requests SET status = 'Approved', admin_note = ?, processed_at = ? WHERE id = ?",
      note, nowIso, req.id
    );
    await db.run(
      `UPDATE transactions SET status = 'completed'
       WHERE user_id = ? AND type = 'withdrawal' AND status = 'pending'
         AND json_extract(meta, '$.requestId') = ?`,
      req.user_id, req.id
    );
    await audit(db, admin.adminId, "withdrawal_action", { id: req.id, action: "approve", amount: req.requested_amount, note });
    return ok({ id: req.id, status: "Approved" });
  }

  /* reject → refund */
  const rounded = Number(req.requested_amount);
  await db.run(
    "UPDATE users SET main_balance = main_balance + ? WHERE id = ?",
    rounded, req.user_id
  );
  const fresh = await db.get(
    "SELECT main_balance, fd_balance, ref_balance FROM users WHERE id = ?", req.user_id
  );
  const after = {
    main: Number(fresh.main_balance),
    fd: Number(fresh.fd_balance),
    ref: Number(fresh.ref_balance),
  };
  await db.run(
    "UPDATE withdrawal_requests SET status = 'Rejected', admin_note = ?, processed_at = ? WHERE id = ?",
    note, nowIso, req.id
  );
  await db.run(
    `UPDATE transactions SET status = 'failed'
     WHERE user_id = ? AND type = 'withdrawal' AND status = 'pending'
       AND json_extract(meta, '$.requestId') = ?`,
    req.user_id, req.id
  );
  const txnId = randomTxnId();
  await db.run(
    `INSERT INTO transactions (id, user_id, type, amount, status, meta, created_at)
     VALUES (?, ?, 'withdrawal_refund', ?, 'completed', ?, ?)`,
    txnId, req.user_id, rounded,
    JSON.stringify({ requestId: req.id, method: req.method, note, mainAfter: after.main }),
    nowIso
  );
  await audit(db, admin.adminId, "withdrawal_action", { id: req.id, action: "reject", refund: rounded, note });
  return ok({ id: req.id, status: "Rejected", wallets: after });
}

/* ---- Admin: withdraw + refer settings ---------------------------- */

/** GET /api/admin/settings — withdraw settings + refer commission rates. */
export async function handleAdminSettings({ db }) {
  const w = await getWithdrawSettings(db);
  const rRow = await db.get("SELECT * FROM refer_settings WHERE id = 1");
  return ok({
    withdraw: w,
    refer: rRow
      ? { level1: Number(rRow.level1), level2: Number(rRow.level2), level3: Number(rRow.level3) }
      : { level1: 8, level2: 3, level3: 1 },
  });
}

function settingsPayloadError(body) {
  const min = Number(body?.minLimit);
  const fee = Number(body?.feePercent);
  if (!Number.isFinite(min) || min < 0) return "Enter a valid minimum limit.";
  if (!Number.isFinite(fee) || fee < 0 || fee > 50) return "Fee percent must be between 0 and 50.";
  for (const t of [body?.startTime, body?.endTime]) {
    if (!/^\d{2}:\d{2}$/.test(String(t ?? ""))) return "Use HH:MM for the schedule window.";
  }
  const days = Array.isArray(body?.activeDays) ? body.activeDays : [];
  const valid = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  if (days.some((d) => !valid.includes(d))) return "Active days are invalid.";
  return null;
}

/** PUT /api/admin/settings  { withdraw: {...}, refer: { level1, level2, level3 } } */
export async function handleAdminSettingsSave({ db, body, admin }) {
  const w = body?.withdraw ?? {};
  const error = settingsPayloadError(w);
  if (error) return fail(400, "settings_invalid", error);
  const r = body?.refer ?? {};
  for (const lvl of [r.level1, r.level2, r.level3]) {
    const v = Number(lvl);
    if (!Number.isFinite(v) || v < 0 || v > 100) {
      return fail(400, "settings_invalid", "Commission rates must be between 0 and 100.");
    }
  }
  const nowIso = new Date().toISOString();
  await db.run(
    `UPDATE withdraw_settings SET min_limit = ?, fee_percent = ?, start_time = ?, end_time = ?,
        active_days = ?, manual_withdraw_enabled = ?, schedule_days_label = ?,
        allowed_hours_label = ?, poster_lock_seconds = ?, updated_at = ? WHERE id = 1`,
    Number(w.minLimit), Number(w.feePercent), String(w.startTime), String(w.endTime),
    JSON.stringify(Array.isArray(w.activeDays) ? w.activeDays : []),
    w.manualWithdrawEnabled === false ? 0 : 1,
    String(w.scheduleDaysLabel ?? ""), String(w.allowedHoursLabel ?? ""),
    Math.max(0, Math.min(60, Number(w.posterLockSeconds ?? 3) || 3)),
    nowIso
  );
  await db.run(
    `UPDATE refer_settings SET level1 = ?, level2 = ?, level3 = ?, updated_at = ? WHERE id = 1`,
    Number(r.level1), Number(r.level2), Number(r.level3), nowIso
  );
  await audit(db, admin.adminId, "settings_save", { withdraw: w, refer: r });
  const w2 = await getWithdrawSettings(db);
  const rRow = await db.get("SELECT * FROM refer_settings WHERE id = 1");
  return ok({
    withdraw: w2,
    refer: rRow
      ? { level1: Number(rRow.level1), level2: Number(rRow.level2), level3: Number(rRow.level3) }
      : { level1: 8, level2: 3, level3: 1 },
  });
}

/* ---- Admin: salary ranks ------------------------------------------ */

/** GET /api/admin/ranks — every rank (incl. inactive). */
export async function handleAdminRanks({ db }) {
  const rows = await db.all("SELECT * FROM salary_ranks ORDER BY sort_order, target_deposit");
  return ok({ items: rows.map(salaryRankRow) });
}

function rankPayloadError(body) {
  const name = String(body?.name ?? "").trim();
  if (name.length < 2 || name.length > 60) return "Enter a rank name.";
  const target = Number(body?.targetDeposit);
  const cash = Number(body?.cashReward);
  const monthly = Number(body?.monthlySalary);
  if (!Number.isFinite(target) || target <= 0) return "Enter a valid target deposit.";
  if (!Number.isFinite(cash) || cash < 0) return "Enter a valid cash reward.";
  if (!Number.isFinite(monthly) || monthly < 0) return "Enter a valid monthly salary.";
  return null;
}

/** POST /api/admin/ranks — create. */
export async function handleAdminRankCreate({ db, body, admin }) {
  const error = rankPayloadError(body);
  if (error) return fail(400, "rank_invalid", error);
  const nowIso = new Date().toISOString();
  const res = await db.run(
    `INSERT INTO salary_ranks (name, target_deposit, cash_reward, monthly_salary, sort_order, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    String(body.name).trim(), Number(body.targetDeposit), Number(body.cashReward),
    Number(body.monthlySalary), Number(body.sortOrder) || 0, body.active === false ? 0 : 1,
    nowIso, nowIso
  );
  if (!res || res.changes !== 1) return fail(500, "internal", "Could not create the rank.");
  await audit(db, admin.adminId, "rank_save", { name: body.name, action: "create" });
  const created = await db.get("SELECT * FROM salary_ranks ORDER BY id DESC LIMIT 1");
  return ok({ rank: salaryRankRow(created) });
}

/** PUT /api/admin/ranks/:id — update. */
export async function handleAdminRankUpdate({ db, id, body, admin }) {
  const existing = await db.get("SELECT * FROM salary_ranks WHERE id = ?", Number(id));
  if (!existing) return fail(404, "rank_not_found", "Rank not found.");
  const error = rankPayloadError(body);
  if (error) return fail(400, "rank_invalid", error);
  await db.run(
    `UPDATE salary_ranks SET name = ?, target_deposit = ?, cash_reward = ?, monthly_salary = ?,
        sort_order = ?, active = ?, updated_at = ? WHERE id = ?`,
    String(body.name).trim(), Number(body.targetDeposit), Number(body.cashReward),
    Number(body.monthlySalary), Number(body.sortOrder) || 0, body.active === false ? 0 : 1,
    new Date().toISOString(), existing.id
  );
  await audit(db, admin.adminId, "rank_save", { id: existing.id, action: "update" });
  const updated = await db.get("SELECT * FROM salary_ranks WHERE id = ?", existing.id);
  return ok({ rank: salaryRankRow(updated) });
}

/** DELETE /api/admin/ranks/:id */
export async function handleAdminRankDelete({ db, id, admin }) {
  const existing = await db.get("SELECT * FROM salary_ranks WHERE id = ?", Number(id));
  if (!existing) return fail(404, "rank_not_found", "Rank not found.");
  const used = await db.get(
    "SELECT COUNT(*) AS c FROM salary_applications WHERE rank_id = ? AND status = 'Pending'",
    existing.id
  );
  if (Number(used?.c ?? 0) > 0) {
    return fail(400, "rank_in_use", "Pending applications exist for this rank. Deactivate it instead.");
  }
  await db.run("DELETE FROM salary_ranks WHERE id = ?", existing.id);
  await audit(db, admin.adminId, "rank_save", { id: existing.id, action: "delete" });
  return ok();
}

/* ---- Admin: salary applications ----------------------------------- */

function salaryAppRow(row) {
  return {
    id: row.id,
    userId: Number(row.user_id),
    rankId: Number(row.rank_id),
    rankName: row.rank_name,
    appType: row.app_type,
    amount: Number(row.amount),
    fullName: row.full_name,
    mobile: row.mobile,
    receiveVia: row.receive_via,
    accountNumber: row.account_number,
    note: row.note || "",
    adminNote: row.admin_note || "",
    status: row.status,
    createdAt: row.created_at,
    processedAt: row.processed_at,
    userName: row.user_name,
    userPhone: row.user_phone,
    userAccount: row.user_account,
  };
}

/** GET /api/admin/salary-apps?type=&status= */
export async function handleAdminSalaryApps({ db, url }) {
  const type = String(url.searchParams.get("type") ?? "").trim();
  const status = String(url.searchParams.get("status") ?? "").trim();
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "200", 10) || 200, 1), 500);
  const where = [];
  const params = [];
  if (type === "reward" || type === "salary") {
    where.push("a.app_type = ?");
    params.push(type);
  }
  if (status === "Pending" || status === "Approved" || status === "Rejected") {
    where.push("a.status = ?");
    params.push(status);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  params.push(limit);
  const rows = await db.all(
    `SELECT a.*, u.name AS user_name, u.phone AS user_phone, u.account_id AS user_account
     FROM salary_applications a JOIN users u ON u.id = a.user_id
     ${whereSql} ORDER BY a.created_at DESC, a.id DESC LIMIT ?`,
    ...params
  );
  return ok({ items: rows.map(salaryAppRow) });
}

/**
 * POST /api/admin/salary-apps/:id  { action: 'approve' | 'reject', note }
 * approve → pays the reward/salary into the member's Main wallet.
 */
export async function handleAdminSalaryAppAction({ db, id, body, admin }) {
  const action = String(body?.action ?? "");
  const note = String(body?.note ?? "").trim().slice(0, 300);
  if (action !== "approve" && action !== "reject") {
    return fail(400, "action_invalid", "Invalid action.");
  }
  const app = await db.get("SELECT * FROM salary_applications WHERE id = ?", String(id));
  if (!app) return fail(404, "app_not_found", "Application not found.");
  if (app.status !== "Pending") {
    return fail(400, "already_processed", "This application was already processed.");
  }
  const nowIso = new Date().toISOString();

  if (action === "reject") {
    await db.run(
      "UPDATE salary_applications SET status = 'Rejected', admin_note = ?, processed_at = ? WHERE id = ?",
      note, nowIso, app.id
    );
    await audit(db, admin.adminId, "salary_app_action", { id: app.id, action: "reject", note });
    return ok({ id: app.id, status: "Rejected" });
  }

  const amount = Number(app.amount);
  await db.run(
    "UPDATE users SET main_balance = main_balance + ? WHERE id = ?",
    amount, app.user_id
  );
  const fresh = await db.get(
    "SELECT main_balance, fd_balance, ref_balance FROM users WHERE id = ?", app.user_id
  );
  const after = {
    main: Number(fresh.main_balance),
    fd: Number(fresh.fd_balance),
    ref: Number(fresh.ref_balance),
  };
  await db.run(
    "UPDATE salary_applications SET status = 'Approved', admin_note = ?, processed_at = ? WHERE id = ?",
    note, nowIso, app.id
  );
  const txnId = randomTxnId();
  await db.run(
    `INSERT INTO transactions (id, user_id, type, amount, status, meta, created_at)
     VALUES (?, ?, 'salary_payout', ?, 'completed', ?, ?)`,
    txnId, app.user_id, amount,
    JSON.stringify({
      appId: app.id, appType: app.app_type, rank: app.rank_name,
      receiveVia: app.receive_via, accountNumber: app.account_number, mainAfter: after.main,
    }),
    nowIso
  );
  await audit(db, admin.adminId, "salary_app_action", { id: app.id, action: "approve", amount, note });
  return ok({ id: app.id, status: "Approved", wallets: after });
}

/* ---- Admin: cashback ---------------------------------------------- */

/** GET /api/admin/cashback — rules + payment history. */
export async function handleAdminCashback({ db, url }) {
  const rules = (await db.all("SELECT * FROM cashback_rules ORDER BY id")).map((r) => ({
    key: r.key,
    label: r.label,
    percent: Number(r.percent),
    minAmount: Number(r.min_amount),
    maxCashback: Number(r.max_cashback),
    active: Number(r.active) === 1,
  }));
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "100", 10) || 100, 1), 300);
  const rows = await db.all(
    `SELECT c.*, u.name AS user_name, u.phone AS user_phone, u.account_id AS user_account
     FROM cashback_payments c JOIN users u ON u.id = c.user_id
     ORDER BY c.created_at DESC, c.id DESC LIMIT ?`,
    limit
  );
  return ok({
    rules,
    history: rows.map((r) => ({
      id: r.id,
      ruleKey: r.rule_key,
      type: r.type_label,
      amount: Number(r.amount),
      userId: Number(r.user_id),
      userName: r.user_name,
      phone: r.user_phone,
      source: r.source || "",
      createdAt: r.created_at,
    })),
  });
}

/** PUT /api/admin/cashback-rules/:key  { label, percent, minAmount, maxCashback, active } */
export async function handleAdminCashbackRuleSave({ db, key, body, admin }) {
  if (key !== "recharge" && key !== "package" && key !== "upline") {
    return fail(404, "rule_not_found", "Unknown cashback rule.");
  }
  const percent = Number(body?.percent);
  const minAmount = Number(body?.minAmount ?? 0);
  const maxCashback = Number(body?.maxCashback ?? 0);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    return fail(400, "rule_invalid", "Percent must be between 0 and 100.");
  }
  if (!Number.isFinite(minAmount) || minAmount < 0) return fail(400, "rule_invalid", "Enter a valid minimum amount.");
  if (!Number.isFinite(maxCashback) || maxCashback < 0) return fail(400, "rule_invalid", "Enter a valid cap.");
  await db.run(
    `UPDATE cashback_rules SET label = ?, percent = ?, min_amount = ?, max_cashback = ?,
        active = ?, updated_at = ? WHERE key = ?`,
    String(body?.label ?? "").trim() || key, percent, minAmount, maxCashback,
    body?.active === false ? 0 : 1, new Date().toISOString(), key
  );
  await audit(db, admin.adminId, "cashback_rule", { key, percent, minAmount, maxCashback });
  return ok();
}

/** POST /api/admin/cashback/credit  { userId, ruleKey, amount, note }
 * Credits the amount to the member's Main wallet, records the payment and
 * queues the member-side cashback popup. */
export async function handleAdminCashbackCredit({ db, body, admin }) {
  const userId = Number(body?.userId);
  const ruleKey = String(body?.ruleKey ?? "recharge");
  const amount = Number(body?.amount);
  const note = String(body?.note ?? "").trim().slice(0, 300);
  if (!Number.isFinite(userId)) return fail(400, "user_required", "Choose a member.");
  if (!Number.isFinite(amount) || amount <= 0) return fail(400, "invalid_amount", "Enter a valid positive amount.");
  const rule = await db.get("SELECT * FROM cashback_rules WHERE key = ?", ruleKey);
  if (!rule) return fail(400, "rule_invalid", "Unknown cashback type.");
  const user = await db.get("SELECT * FROM users WHERE id = ?", userId);
  if (!user) return fail(404, "user_not_found", "Member not found.");
  const rounded = Math.round(amount * 100) / 100;

  await db.run("UPDATE users SET main_balance = main_balance + ? WHERE id = ?", rounded, userId);
  const fresh = await db.get(
    "SELECT main_balance, fd_balance, ref_balance FROM users WHERE id = ?", userId
  );
  const after = {
    main: Number(fresh.main_balance),
    fd: Number(fresh.fd_balance),
    ref: Number(fresh.ref_balance),
  };
  let cbId = "CB-" + randomOrderId();
  for (let i = 0; i < 5; i++) {
    const clash = await db.get("SELECT id FROM cashback_payments WHERE id = ?", cbId);
    if (!clash) break;
    cbId = "CB-" + randomOrderId();
  }
  const nowIso = new Date().toISOString();
  await db.run(
    `INSERT INTO cashback_payments (id, user_id, rule_key, type_label, amount, source, read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    cbId, userId, ruleKey, String(rule.label), rounded, note, nowIso
  );
  const txnId = randomTxnId();
  await db.run(
    `INSERT INTO transactions (id, user_id, type, amount, status, meta, created_at)
     VALUES (?, ?, 'cashback', ?, 'completed', ?, ?)`,
    txnId, userId, rounded,
    JSON.stringify({ cashbackId: cbId, label: rule.label, note, mainAfter: after.main }),
    nowIso
  );
  await audit(db, admin.adminId, "cashback_credit", { userId, ruleKey, amount: rounded, note, cbId });
  return ok({ cashback: { id: cbId, typeLabel: rule.label, amount: rounded }, wallets: after });
}

/* ---- Admin: support ------------------------------------------------ */

/** GET /api/admin/support — config + every agent (incl. inactive). */
export async function handleAdminSupport({ db }) {
  const cfgRow = await db.get("SELECT * FROM support_config WHERE id = 1");
  const agents = await db.all("SELECT * FROM support_agents ORDER BY sort_order, id");
  return ok({
    official: cfgRow
      ? { title: cfgRow.official_title, btnText: cfgRow.official_btn_text, url: cfgRow.official_url }
      : { title: "BENEFIX Official", btnText: "Join channel", url: "https://t.me/BENEFIX_Official" },
    teams: agents.map((a) => ({
      id: Number(a.id),
      name: a.name,
      role: a.role,
      contact: a.contact,
      hours: a.hours,
      sortOrder: Number(a.sort_order) || 0,
      active: Number(a.active) === 1,
    })),
  });
}

/** PUT /api/admin/support-config  { title, btnText, url } */
export async function handleAdminSupportConfigSave({ db, body, admin }) {
  const title = String(body?.title ?? "").trim();
  const btnText = String(body?.btnText ?? "").trim();
  const url = String(body?.url ?? "").trim();
  if (title.length < 2) return fail(400, "config_invalid", "Enter the official channel title.");
  if (!/^https?:\/\/.+/.test(url)) return fail(400, "config_invalid", "Enter a valid channel URL.");
  await db.run(
    `UPDATE support_config SET official_title = ?, official_btn_text = ?, official_url = ?, updated_at = ?
     WHERE id = 1`,
    title, btnText || "Join channel", url, new Date().toISOString()
  );
  await audit(db, admin.adminId, "support_config", { title, url });
  return ok();
}

function agentPayloadError(body) {
  const name = String(body?.name ?? "").trim();
  const role = String(body?.role ?? "").trim();
  const contact = String(body?.contact ?? "").trim();
  if (name.length < 2 || name.length > 60) return "Enter the team name.";
  if (role.length < 2 || role.length > 80) return "Enter the team role.";
  if (!/^https?:\/\/.+/.test(contact)) return "Enter a valid contact URL (https://t.me/...).";
  return null;
}

/** POST /api/admin/support-agents */
export async function handleAdminAgentCreate({ db, body, admin }) {
  const error = agentPayloadError(body);
  if (error) return fail(400, "agent_invalid", error);
  const nowIso = new Date().toISOString();
  const res = await db.run(
    `INSERT INTO support_agents (name, role, contact, hours, sort_order, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    String(body.name).trim(), String(body.role).trim(), String(body.contact).trim(),
    String(body.hours ?? "").trim() || "24/7 Live Desk",
    Number(body.sortOrder) || 0, body.active === false ? 0 : 1, nowIso, nowIso
  );
  if (!res || res.changes !== 1) return fail(500, "internal", "Could not create the team.");
  await audit(db, admin.adminId, "support_agent_save", { name: body.name, action: "create" });
  const created = await db.get("SELECT * FROM support_agents ORDER BY id DESC LIMIT 1");
  return ok({
    team: {
      id: Number(created.id), name: created.name, role: created.role, contact: created.contact,
      hours: created.hours, sortOrder: Number(created.sort_order) || 0, active: Number(created.active) === 1,
    },
  });
}

/** PUT /api/admin/support-agents/:id */
export async function handleAdminAgentUpdate({ db, id, body, admin }) {
  const existing = await db.get("SELECT * FROM support_agents WHERE id = ?", Number(id));
  if (!existing) return fail(404, "agent_not_found", "Support team not found.");
  const error = agentPayloadError(body);
  if (error) return fail(400, "agent_invalid", error);
  await db.run(
    `UPDATE support_agents SET name = ?, role = ?, contact = ?, hours = ?, sort_order = ?, active = ?, updated_at = ?
     WHERE id = ?`,
    String(body.name).trim(), String(body.role).trim(), String(body.contact).trim(),
    String(body.hours ?? "").trim() || existing.hours,
    Number(body.sortOrder) || 0, body.active === false ? 0 : 1,
    new Date().toISOString(), existing.id
  );
  await audit(db, admin.adminId, "support_agent_save", { id: existing.id, action: "update" });
  return ok();
}

/** DELETE /api/admin/support-agents/:id */
export async function handleAdminAgentDelete({ db, id, admin }) {
  const removed = await db.run("DELETE FROM support_agents WHERE id = ?", Number(id));
  if (!removed || removed.changes === 0) return fail(404, "agent_not_found", "Support team not found.");
  await audit(db, admin.adminId, "support_agent_save", { id: Number(id), action: "delete" });
  return ok();
}

/* ---- Admin: events (banner image upload) --------------------------- */

const EVENT_IMAGE_MAX_CHARS = 700_000; // ~500 KB JPEG data URL for event banners

function eventPayloadError(body) {
  const title = String(body?.title ?? "").trim();
  if (title.length < 3 || title.length > 120) return "Enter an event title.";
  const status = String(body?.status ?? "");
  if (!["Ongoing", "Upcoming", "Ended"].includes(status)) return "Choose a valid status.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body?.startDate ?? ""))) return "Enter a valid start date.";
  return null;
}

/** GET /api/admin/events — every event (incl. inactive). */
export async function handleAdminEvents({ db }) {
  const rows = await db.all("SELECT * FROM events ORDER BY sort_order, id DESC");
  return ok({ items: rows.map((r) => eventRow(r)) });
}

/** POST /api/admin/events — create (bannerImage data URL optional). */
export async function handleAdminEventCreate({ db, body, admin }) {
  const error = eventPayloadError(body);
  if (error) return fail(400, "event_invalid", error);
  let bannerImage = null;
  const img = body?.bannerImage;
  if (img != null && img !== "") {
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(img))) {
      return fail(400, "banner_invalid", "Only JPG, PNG or WEBP banner images are allowed.");
    }
    if (String(img).length > EVENT_IMAGE_MAX_CHARS) {
      return fail(400, "banner_invalid", "Banner image is too large. Use a smaller image.");
    }
    bannerImage = String(img);
  }
  const nowIso = new Date().toISOString();
  const res = await db.run(
    `INSERT INTO events (title, description, circular_code, start_date, status, banner_preset,
        banner_image, box1_label, box1_value, box2_label, box2_value, sort_order, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    String(body.title).trim(), String(body.description ?? "").trim(),
    String(body.circularCode ?? "").trim(), String(body.startDate), String(body.status),
    String(body.bannerPreset ?? "navy-blue"), bannerImage,
    String(body.box1Label ?? "").trim(), String(body.box1Value ?? "").trim(),
    String(body.box2Label ?? "").trim(), String(body.box2Value ?? "").trim(),
    Number(body.sortOrder) || 0, body.active === false ? 0 : 1, nowIso, nowIso
  );
  if (!res || res.changes !== 1) return fail(500, "internal", "Could not create the event.");
  await audit(db, admin.adminId, "event_save", { title: body.title, action: "create" });
  const created = await db.get("SELECT * FROM events ORDER BY id DESC LIMIT 1");
  return ok({ event: eventRow(created) });
}

/** PUT /api/admin/events/:id — update every field incl. banner. */
export async function handleAdminEventUpdate({ db, id, body, admin }) {
  const existing = await db.get("SELECT * FROM events WHERE id = ?", Number(id));
  if (!existing) return fail(404, "event_not_found", "Event not found.");
  const error = eventPayloadError(body);
  if (error) return fail(400, "event_invalid", error);
  let bannerImage = existing.banner_image;
  const img = body?.bannerImage;
  if (img === "") {
    bannerImage = null; // explicit clear
  } else if (img != null && img !== undefined) {
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(img))) {
      return fail(400, "banner_invalid", "Only JPG, PNG or WEBP banner images are allowed.");
    }
    if (String(img).length > EVENT_IMAGE_MAX_CHARS) {
      return fail(400, "banner_invalid", "Banner image is too large. Use a smaller image.");
    }
    bannerImage = String(img);
  }
  await db.run(
    `UPDATE events SET title = ?, description = ?, circular_code = ?, start_date = ?, status = ?,
        banner_preset = ?, banner_image = ?, box1_label = ?, box1_value = ?, box2_label = ?, box2_value = ?,
        sort_order = ?, active = ?, updated_at = ? WHERE id = ?`,
    String(body.title).trim(), String(body.description ?? "").trim(),
    String(body.circularCode ?? "").trim(), String(body.startDate), String(body.status),
    String(body.bannerPreset ?? "navy-blue"), bannerImage,
    String(body.box1Label ?? "").trim(), String(body.box1Value ?? "").trim(),
    String(body.box2Label ?? "").trim(), String(body.box2Value ?? "").trim(),
    Number(body.sortOrder) || 0, body.active === false ? 0 : 1,
    new Date().toISOString(), existing.id
  );
  await audit(db, admin.adminId, "event_save", { id: existing.id, action: "update" });
  const updated = await db.get("SELECT * FROM events WHERE id = ?", existing.id);
  return ok({ event: eventRow(updated) });
}

/** DELETE /api/admin/events/:id */
export async function handleAdminEventDelete({ db, id, admin }) {
  const removed = await db.run("DELETE FROM events WHERE id = ?", Number(id));
  if (!removed || removed.changes === 0) return fail(404, "event_not_found", "Event not found.");
  await audit(db, admin.adminId, "event_save", { id: Number(id), action: "delete" });
  return ok();
}

/* ---- Admin: impersonation ("View as Login") ------------------------ */

/**
 * POST /api/admin/impersonate/:userId
 * Mints a one-time token (60 s TTL) and returns the claim URL on the USER
 * site: <userSiteUrl>/impersonate?t=<token>. The user site claims it and
 * issues a real member session — the admin then sees & does everything.
 */
export async function handleAdminImpersonate({ db, cfg, id, admin }) {
  const user = await db.get("SELECT * FROM users WHERE id = ?", Number(id));
  if (!user) return fail(404, "user_not_found", "Member not found.");
  if (String(user.status ?? "Active") === "Suspended") {
    return fail(400, "user_suspended", "Suspended members cannot be impersonated.");
  }
  const token = randomHex(32);
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const ttlMs = 60 * 1000;
  await db.run(
    `INSERT INTO impersonation_tokens (token_hash, user_id, admin_id, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    tokenHash, user.id, String(admin.adminId ?? "root"), now + ttlMs, now
  );
  await audit(db, admin.adminId, "impersonate_mint", { userId: user.id, accountId: user.account_id });
  const base = String(cfg.userSiteUrl ?? "http://localhost:3000").replace(/\/+$/, "");
  return ok({
    token,
    claimUrl: `${base}/impersonate?t=${encodeURIComponent(token)}`,
    expiresInSec: 60,
  });
}
