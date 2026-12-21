"use client";

import {
  Smartphone,
  UserPlus,
  ChevronRight,
  PlusCircle,
  MinusCircle,
} from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { StatusBadge } from "@/components/ui/Badges";
import { useStore } from "@/lib/store";
import { fmtBDT, getReferralLevels, getUserById, initialsOf } from "@/lib/helpers";
import { useRef } from "react";

/* --- 5.5 USER VIEW INFO PAGE --- */
export default function UserInfo({ userId }: { userId: string }) {
  const { state, ui, setUi, navigate, updateState, rerender, showToast } = useStore();
  const user = getUserById(state, userId);
  const walletRef = useRef<HTMLSelectElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  if (!user) {
    return (
      <div className="animate-view">
        <TopAppBar title="User Info" />
        <div className="p-6 text-center text-xs text-slate-500">User not found.</div>
      </div>
    );
  }

  const upline = user.uplineId ? getUserById(state, user.uplineId) : null;
  const refs = getReferralLevels(state, user.id);

  const setUserStatus = (newStatus: "Active" | "Hold" | "Suspended") => {
    updateState((draft) => {
      const u = draft.users.find((x) => x.id === user.id);
      if (u) u.status = newStatus;
    });
    showToast(`${user.name} status updated to ${newStatus}`, "success");
    rerender();
  };

  const adjustUserBalance = (action: "add" | "deduct") => {
    const wallet = walletRef.current?.value ?? "mainBalance";
    const amt = Number(amountRef.current?.value);
    if (isNaN(amt) || amt <= 0) {
      showToast("Enter a valid positive amount", "error");
      return;
    }
    const current = Number((user as unknown as Record<string, number>)[wallet]);
    if (action === "deduct" && current < amt) {
      showToast("Insufficient balance in selected wallet", "error");
      return;
    }
    updateState((draft) => {
      const u = draft.users.find((x) => x.id === user.id);
      if (!u) return;
      const key = wallet as "mainBalance" | "fdrBalance" | "referBalance";
      u[key] = action === "add" ? Number(u[key]) + amt : Number(u[key]) - amt;
    });
    const walletLabel = wallet === "mainBalance" ? "Main Wallet" : wallet === "fdrBalance" ? "FDR Wallet" : "Refer Wallet";
    showToast(`${action === "add" ? "Added" : "Deducted"} ${fmtBDT(amt)} (${walletLabel})`, "success");
    rerender();
  };

  const enterImpersonation = () => {
    setUi({ impersonateUserId: user.id, userTab: "Home", userSubView: null });
    navigate("user-app", { userId: user.id });
  };

  return (
    <div className="pb-10 animate-view">
      <TopAppBar
        title="Member Profile"
        right={<span className="text-[11px] font-bold bg-white/15 px-2.5 py-1 rounded-full">{user.id}</span>}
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
                  ID: <span className="font-bold text-navy">{user.id}</span> • Code:{" "}
                  <span className="font-bold text-brand">{user.referCode}</span>
                </p>
              </div>
            </div>
            <StatusBadge status={user.status} />
          </div>

          {/* View as Login Button */}
          <button
            onClick={enterImpersonation}
            className="mt-4 w-full py-3 rounded-xl bg-brand hover:bg-brand-dark active:scale-[0.99] text-white text-xs font-bold shadow-md shadow-brand/20 transition flex items-center justify-center gap-2"
          >
            <Smartphone className="w-4 h-4" />
            <span>View as Login (Full User App)</span>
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
              {upline ? (
                <>
                  <button
                    onClick={() => navigate("user-info", { userId: upline.id })}
                    className="text-sm font-extrabold text-brand hover:underline text-left"
                  >
                    {upline.name}
                  </button>
                  <p className="text-[11px] text-slate-500">
                    {upline.phone} • {upline.id}
                  </p>
                </>
              ) : (
                <p className="text-sm font-bold text-navy">Direct Join</p>
              )}
            </div>
          </div>
          {upline ? (
            <button
              onClick={() => navigate("user-info", { userId: upline.id })}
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
              <p className="text-base font-extrabold text-indigo-700 mt-0.5">{fmtBDT(user.fdrBalance)}</p>
            </div>
            <div className="bg-violet-50/70 border border-violet-100 rounded-xl p-3">
              <p className="text-[11px] font-semibold text-slate-500">Refer Balance</p>
              <p className="text-base font-extrabold text-violet-700 mt-0.5">{fmtBDT(user.referBalance)}</p>
            </div>
            <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-3">
              <p className="text-[11px] font-semibold text-slate-500">Total Deposit</p>
              <p className="text-base font-extrabold text-emerald-700 mt-0.5">{fmtBDT(user.totalDeposit)}</p>
            </div>
            <div className="col-span-2 bg-amber-50/70 border border-amber-100 rounded-xl p-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">Total Withdrawal</span>
              <span className="text-base font-extrabold text-amber-700">{fmtBDT(user.totalWithdrawal)}</span>
            </div>
          </div>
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
                <option value="mainBalance">Main Wallet ({fmtBDT(user.mainBalance)})</option>
                <option value="fdrBalance">FDR Wallet ({fmtBDT(user.fdrBalance)})</option>
                <option value="referBalance">Refer Wallet ({fmtBDT(user.referBalance)})</option>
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
              Total Refer: {refs.total}
            </span>
          </div>

          <div className="space-y-2">
            {[
              { level: 1, title: "Level 1 (Direct)", list: refs.level1, rate: state.referCommission.level1 },
              { level: 2, title: "Level 2", list: refs.level2, rate: state.referCommission.level2 },
              { level: 3, title: "Level 3", list: refs.level3, rate: state.referCommission.level3 },
            ].map((row) => (
              <div key={row.level} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div>
                  <p className="text-xs font-bold text-navy">{row.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {row.list.length} members • {row.rate}% commission
                  </p>
                </div>
                <button
                  onClick={() => navigate("user-refer-level", { userId: user.id, level: String(row.level) })}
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
