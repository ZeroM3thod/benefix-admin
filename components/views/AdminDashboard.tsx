"use client";

import {
  ShieldCheck,
  LogOut,
  Users,
  TrendingUp,
  Wallet,
  UserCheck,
  ArrowDownLeft,
  ArrowUpRight,
  Layers,
  GitBranch,
  Award,
  Headphones,
  Gift,
  Megaphone,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import { fmtBDT } from "@/lib/helpers";

/* --- 5.2 MAIN ADMIN DASHBOARD — real numbers from the shared database --- */
type Overview = {
  ok: true;
  users: { total: number; active: number; hold: number; suspended: number };
  balances: { main: number; fd: number; ref: number };
  totals: { deposit: number; withdraw: number };
  pending: { withdrawals: number; withdrawAmount: number; salaryApps: number; cashbackTotal: number };
  fd: { activePlans: number; locked: number };
  packages: number;
};

export default function AdminDashboard() {
  const { state, navigate, updateState, resetTo, showToast } = useStore();
  const overview = useApi<Overview>("admin_overview", "/api/admin/overview");
  const ov = overview.data;

  const totalUsers = ov?.users.total ?? 0;
  const totalDeposit = ov?.totals.deposit ?? 0;
  const totalWithdraw = ov?.totals.withdraw ?? 0;
  const totalActive = ov?.users.active ?? 0;

  /* Deposit module stays on demo data (unchanged by design) — withdrawals
     and salary applications come from the live database. */
  const pendingDeposits = state.deposits.filter((d) => d.status === "Pending").length;
  const pendingWithdraws = ov?.pending.withdrawals ?? 0;
  const pendingSalary = ov?.pending.salaryApps ?? 0;

  const navItems = [
    { label: "User", icon: Users, color: "bg-sky-50 text-brand", view: "users-list" as const, badge: totalUsers },
    { label: "Deposit", icon: ArrowDownLeft, color: "bg-emerald-50 text-emerald-600", view: "deposits" as const, badge: pendingDeposits > 0 ? pendingDeposits : null },
    { label: "Withdraw", icon: ArrowUpRight, color: "bg-amber-50 text-amber-600", view: "withdrawals" as const, badge: pendingWithdraws > 0 ? pendingWithdraws : null },
    { label: "Package", icon: Layers, color: "bg-indigo-50 text-indigo-600", view: "package-module" as const, badge: ov && ov.packages > 0 ? ov.packages : null },
    { label: "Refer Team", icon: GitBranch, color: "bg-violet-50 text-violet-600", view: "refer-commission" as const, badge: null },
    { label: "Salary", icon: Award, color: "bg-rose-50 text-rose-600", view: "salary-main" as const, badge: pendingSalary > 0 ? pendingSalary : null },
    { label: "Support", icon: Headphones, color: "bg-teal-50 text-teal-600", view: "support-manage" as const, badge: null },
    { label: "Cashback", icon: Gift, color: "bg-pink-50 text-pink-600", view: "cashback" as const, badge: null },
    { label: "Event", icon: Megaphone, color: "bg-blue-50 text-blue-700", view: "events" as const, badge: null },
  ];

  const logout = async () => {
    try {
      const { api } = await import("@/lib/api");
      await api("/admin/logout", { method: "POST" });
    } catch {
      /* session may already be gone */
    }
    try {
      window.localStorage.removeItem("sv_admin_cache:admin_me");
    } catch {
      /* ignore */
    }
    updateState((draft) => {
      draft.isAdminLoggedIn = false;
    });
    resetTo("admin-login");
    showToast("Logged out safely");
  };

  return (
    <div className="pb-8 animate-view">
      {/* Top Branded Header */}
      <div className="bg-navy text-white px-5 pt-5 pb-14 rounded-b-3xl shadow-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand/20 border border-brand/40 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-brand" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight">
                BENE<span className="text-brand">FIX</span>
              </h1>
              <p className="text-[11px] text-slate-300 font-medium">Admin Control Panel</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-rose-500/80 transition text-xs font-semibold flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* 2x2 Overview Cards */}
      <div className="px-4 -mt-9">
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Total User</span>
              <span className="w-7 h-7 rounded-lg bg-sky-50 text-brand flex items-center justify-center">
                <Users className="w-4 h-4" />
              </span>
            </div>
            <p className="text-xl font-extrabold text-navy">{totalUsers}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Registered accounts</p>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Total Deposit</span>
              <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </span>
            </div>
            <p className="text-xl font-extrabold text-navy">{fmtBDT(totalDeposit)}</p>
            <p className="text-[11px] text-emerald-600 font-semibold mt-0.5">{pendingDeposits} pending review</p>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Total Withdraw</span>
              <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <Wallet className="w-4 h-4" />
              </span>
            </div>
            <p className="text-xl font-extrabold text-navy">{fmtBDT(totalWithdraw)}</p>
            <p className="text-[11px] text-amber-600 font-semibold mt-0.5">{pendingWithdraws} pending payout</p>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Active Member</span>
              <span className="w-7 h-7 rounded-lg bg-blue-50 text-brand flex items-center justify-center">
                <UserCheck className="w-4 h-4" />
              </span>
            </div>
            <p className="text-xl font-extrabold text-navy">{totalActive}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Verified active status</p>
          </div>
        </div>
      </div>

      {/* 9 Navigation Control Grid */}
      <div className="px-4 mt-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">Management Modules</h2>
          <span className="text-[11px] font-semibold text-brand">9 Controls</span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm grid grid-cols-3 gap-3">
          {navItems.map((item) => (
            <button
              key={item.label}
              onClick={() => navigate(item.view)}
              className="relative flex flex-col items-center justify-center gap-2 py-4 px-2 rounded-2xl bg-slate-50/70 hover:bg-brand-light/50 border border-slate-100 hover:border-brand/30 active:scale-95 transition"
            >
              {item.badge !== null ? (
                <span className="absolute top-2 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-brand text-white text-[10px] font-bold flex items-center justify-center">
                  {item.badge}
                </span>
              ) : null}
              <div className={`w-11 h-11 rounded-2xl ${item.color} flex items-center justify-center shadow-xs`}>
                <item.icon className="w-5 h-5" />
              </div>
              <span className="text-xs font-bold text-navy text-center leading-tight">{item.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
