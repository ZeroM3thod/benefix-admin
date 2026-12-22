"use client";

import { useRef, useState } from "react";
import {
  Smartphone,
  UserPlus,
  ChevronRight,
  PlusCircle,
  MinusCircle,
  Lock,
} from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { StatusBadge } from "@/components/ui/Badges";
import { useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import { fmtBDT, initialsOf } from "@/lib/helpers";

/* --- 5.5 USER VIEW INFO PAGE — real member data from the shared database --- */
type AdminUser = {
  id: number;
  accountId: string;
  name: string;
  phone: string;
  status: string;
  mainBalance: number;
  fdBalance: number;
  refBalance: number;
  totalDeposit: number;
  totalWithdraw: number;
  directRefs: number;
  upline: { id: number; accountId: string; name: string; phone: string } | null;
};

type FdOrder = {
  id: string;
  packageName: string;
  amount: number;
  dailyRate: number;
  tierLabel: string | null;
  status: string;
  startAt: string;
  maturityAt: string | null;
};

type DetailResponse = {
  ok: true;
  user: AdminUser;
  levels: {
    level1: AdminUser[];
    level2: AdminUser[];
    level3: AdminUser[];
    total: number;
  };
  fdOrders: FdOrder[];
};

export default function UserInfo({ userId }: { userId: string }) {
  const { state, navigate, showToast, rerender } = useStore();
  const detail = useApi<DetailResponse>(
    `admin_user_${userId}`,
    `/api/admin/users/${userId}`,
    { enabled: !!userId }
  );
  const walletRef = useRef<HTMLSelectElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  const user = detail.data?.user ?? null;
  const levels = detail.data?.levels;
  const fdOrders = detail.data?.fdOrders ?? [];

  if (!userId) {
    return (
      <div className="animate-view">
        <TopAppBar title="Member Profile" />
        <div className="p-6 text-center text-xs text-slate-500">No member selected.</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="animate-view">
        <TopAppBar title="Member Profile" />
        <div className="p-6 text-center text-xs text-slate-500">
          {detail.loading ? "Loading member…" : "Member not found."}
        </div>
      </div>
    );
  }

  const setUserStatus = async (newStatus: "Active" | "Hold" | "Suspended") => {
    try {
      const { api } = await import("@/lib/api");
      await api(`/admin/users/${user.id}/status`, { method: "POST", body: { status: newStatus } });
      showToast(`${user.name} status updated to ${newStatus}`, "success");
      rerender();
      void detail.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update the status.", "error");
    }
  };

  const adjustUserBalance = async (action: "add" | "deduct") => {
    const wallet = walletRef.current?.value ?? "main";
    const amt = Number(amountRef.current?.value);
    if (isNaN(amt) || amt <= 0) {
      showToast("Enter a valid positive amount", "error");
      return;
    }
    try {
      const { api } = await import("@/lib/api");
      await api(`/admin/users/${user.id}/balance`, {
        method: "POST",
        body: { wallet, action, amount: amt, note: "Admin panel adjustment" },
      });
      const walletLabel =
        wallet === "main" ? "Main Wallet" : wallet === "fd" ? "FDR Wallet" : "Refer Wallet";
      showToast(`${action === "add" ? "Added" : "Deducted"} ${fmtBDT(amt)} (${walletLabel})`, "success");
      amountRef.current!.value = "";
      rerender();
      void detail.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not adjust the balance.", "error");
    }
  };

  /* "View as Login" — mints a one-time token and auto-logs-in as this
     member on the USER site (full account access, see & do everything). */
  const [impBusy, setImpBusy] = useState(false);
  const enterImpersonation = async () => {
    if (impBusy) return;
    setImpBusy(true);
    try {
      const { api } = await import("@/lib/api");
      const res = await api<{ ok: true; claimUrl: string }>(`/admin/impersonate/${user.id}`, {
        method: "POST",
      });
      window.open(res.claimUrl, "_blank");
      showToast("Opening the member account on the user site…", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not start impersonation.", "error");
    } finally {
      setImpBusy(false);
    }
  };

  /* Optional in-panel preview of the member app (no login). */
  const openPanelPreview = () => {
    navigate("user-app", { userId: String(user.id) });
  };

  const rc = state.referCommission;

  return (
    <div className="pb-10 animate-view">
      <TopAppBar
        title="Member Profile"
        right={<span className="text-[11px] font-bold bg-white/15 px-2.5 py-1 rounded-full">{user.accountId}</span>}
      />

      <div className="p-4 space-y-4">
        {/* Header Card */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-navy text-white font-extrabold text-base flex items-center justify-center shrink-0">
                {initialsOf(user.name)}
              </div>
              <div>
                <h2 className="text-base font-extrabold text-navy">{user.name}</h2>
                <p className="text-xs font-semibold text-slate-500">{user.phone}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  ID: <span className="font-bold text-navy">{user.accountId}</span> • Code:{" "}
                  <span className="font-bold text-brand">{user.accountId}</span>
                </p>
              </div>
            </div>
            <StatusBadge status={user.status} />
          </div>

          {/* View as Login Button — real session on the user site */}
          <button
            onClick={enterImpersonation}
            disabled={impBusy}
            className="mt-4 w-full py-3 rounded-xl bg-brand hover:bg-brand-dark active:scale-[0.99] text-white text-xs font-bold shadow-md shadow-brand/20 transition flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Smartphone className="w-4 h-4" />
            <span>{impBusy ? "Preparing session…" : "View as Login (Full User App)"}</span>
          </button>
          <button
            onClick={openPanelPreview}
            className="mt-2 w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-navy text-xs font-bold transition"
          >
            Open In-Panel Preview
          </button>
        </div>

        {/* Referred By (Upline Card) */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-brand flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">Referred By (Upline)</p>
              {user.upline ? (
                <>
                  <button
                    onClick={() => navigate("user-info", { userId: String(user.upline!.id) })}
                    className="text-sm font-extrabold text-brand hover:underline text-left"
                  >
                    {user.upline.name}
                  </button>
                  <p className="text-[11px] text-slate-500">
                    {user.upline.phone} • {user.upline.accountId}
                  </p>
                </>
              ) : (
                <p className="text-sm font-bold text-navy">Direct Join</p>
              )}
            </div>
          </div>
          {user.upline ? (
            <button
              onClick={() => navigate("user-info", { userId: String(user.upline!.id) })}
              className="p-2 rounded-xl bg-slate-50 text-slate-500 hover:text-brand"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : null}
        </div>

        {/* 3 Wallets & Stats Grid */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
          <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-3">
            Wallets &amp; Financial Summary
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-sky-50/70 border border-sky-100 rounded-xl p-3">
              <p className="text-[11px] font-semibold text-slate-500">Main Balance</p>
              <p className="text-base font-extrabold text-navy mt-0.5">{fmtBDT(user.mainBalance)}</p>
            </div>
            <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-3">
              <p className="text-[11px] font-semibold text-slate-500">FDR Balance (Locked)</p>
              <p className="text-base font-extrabold text-indigo-700 mt-0.5">{fmtBDT(user.fdBalance)}</p>
            </div>
            <div className="bg-violet-50/70 border border-violet-100 rounded-xl p-3">
              <p className="text-[11px] font-semibold text-slate-500">Refer Balance</p>
              <p className="text-base font-extrabold text-violet-700 mt-0.5">{fmtBDT(user.refBalance)}</p>
            </div>
            <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-3">
              <p className="text-[11px] font-semibold text-slate-500">Total Deposit</p>
              <p className="text-base font-extrabold text-emerald-700 mt-0.5">{fmtBDT(user.totalDeposit)}</p>
            </div>
            <div className="col-span-2 bg-amber-50/70 border border-amber-100 rounded-xl p-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">Total Withdrawal</span>
              <span className="text-base font-extrabold text-amber-700">{fmtBDT(user.totalWithdraw)}</span>
            </div>
          </div>
        </div>

        {/* Fixed Deposit Orders (real) */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">Fixed Deposit Orders</h3>
            <span className="px-2.5 py-0.5 rounded-full bg-brand-light text-brand text-[11px] font-extrabold">
              {fdOrders.length} total
            </span>
          </div>
          {fdOrders.length === 0 ? (
            <p className="text-[11px] text-slate-400">No locked packages yet.</p>
          ) : (
            <div className="space-y-2">
              {fdOrders.map((o) => (
                <div key={o.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-navy flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="truncate">{o.packageName}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {o.id} • {o.tierLabel ?? "Daily payout"} • {o.status}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-extrabold text-navy">{fmtBDT(o.amount)}</p>
                    <p className="text-[11px] font-bold text-emerald-600">{o.dailyRate}% daily</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Account Status Controls */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
          <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-1">Account Status Controls</h3>
          <p className="text-[11px] text-slate-400 mb-3">Hold blocks transactions; Suspend blocks login access.</p>
          <div className="grid grid-cols-3 gap-2">
            {(["Active", "Hold", "Suspended"] as const).map((st) => {
              const label = st === "Suspended" ? "Suspend" : st;
              const active = user.status === st;
              const cls = active
                ? st === "Active"
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : st === "Hold"
                    ? "bg-amber-500 text-white border-amber-500"
                    : "bg-rose-600 text-white border-rose-600"
                : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100";
              return (
                <button
                  key={st}
                  onClick={() => setUserStatus(st)}
                  className={`py-2.5 rounded-xl border text-xs font-bold transition ${cls}`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Manual Balance Adjustment Card (Inline, No Popup) */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
          <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-3">Manual Balance Adjustment</h3>
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Select Wallet</label>
              <select
                ref={walletRef}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:border-brand focus:outline-none"
              >
                <option value="main">Main Wallet ({fmtBDT(user.mainBalance)})</option>
                <option value="fd">FDR Wallet ({fmtBDT(user.fdBalance)})</option>
                <option value="ref">Refer Wallet ({fmtBDT(user.refBalance)})</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Amount (BDT)</label>
              <input
                ref={amountRef}
                type="number"
                min={1}
                placeholder="Enter amount e.g. 500"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => adjustUserBalance("add")}
                className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Add Balance</span>
              </button>
              <button
                onClick={() => adjustUserBalance("deduct")}
                className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5"
              >
                <MinusCircle className="w-4 h-4" />
                <span>Deduct Balance</span>
              </button>
            </div>
          </div>
        </div>

        {/* 3-Level Referral Team Breakdown */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">3-Level Referral Team</h3>
            <span className="px-2.5 py-0.5 rounded-full bg-brand-light text-brand text-[11px] font-extrabold">
              Total Refer: {levels?.total ?? 0}
            </span>
          </div>

          <div className="space-y-2">
            {[
              { level: 1, title: "Level 1 (Direct)", count: levels?.level1.length ?? 0, rate: rc.level1 },
              { level: 2, title: "Level 2", count: levels?.level2.length ?? 0, rate: rc.level2 },
              { level: 3, title: "Level 3", count: levels?.level3.length ?? 0, rate: rc.level3 },
            ].map((row) => (
              <div key={row.level} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div>
                  <p className="text-xs font-bold text-navy">{row.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {row.count} members • {row.rate}% commission
                  </p>
                </div>
                <button
                  onClick={() => navigate("user-refer-level", { userId: String(user.id), level: String(row.level) })}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-brand hover:border-brand transition"
                >
                  View
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
