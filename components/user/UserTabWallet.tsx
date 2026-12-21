"use client";

import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtBDT } from "@/lib/helpers";
import { StatusBadge } from "@/components/ui/Badges";
import type { User } from "@/lib/types";

/* --- User Tab: Wallet --- */
export default function UserTabWallet({
  user,
  onSubView,
}: {
  user: User;
  onSubView: (subView: string) => void;
}) {
  const { state } = useStore();
  const userDeposits = state.deposits.filter((d) => d.userId === user.id);
  const userWithdrawals = state.withdrawals.filter((w) => w.userId === user.id);

  const txs = [
    ...userDeposits.map((d) => ({
      id: d.id,
      kind: "Deposit",
      amt: d.amount,
      method: d.method,
      date: d.dateTime,
      status: d.status,
    })),
    ...userWithdrawals.map((w) => ({
      id: w.id,
      kind: "Withdraw",
      amt: w.requestedAmount,
      method: w.method,
      date: w.dateTime,
      status: w.status,
    })),
  ];

  return (
    <div className="p-4 space-y-5">
      {/* 3 Wallets */}
      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3">
        <h2 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">My Wallets</h2>
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-sky-50 border border-sky-100 rounded-xl p-3">
            <span className="text-[10px] font-bold text-slate-500 block">Main</span>
            <span className="text-sm font-extrabold text-navy">{fmtBDT(user.mainBalance)}</span>
          </div>
          <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-3">
            <span className="text-[10px] font-bold text-slate-500 block">FDR Locked</span>
            <span className="text-sm font-extrabold text-indigo-700">{fmtBDT(user.fdrBalance)}</span>
          </div>
          <div className="bg-violet-50 border border-violet-100 rounded-xl p-3">
            <span className="text-[10px] font-bold text-slate-500 block">Refer</span>
            <span className="text-sm font-extrabold text-violet-700">{fmtBDT(user.referBalance)}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            onClick={() => onSubView("deposit")}
            className="py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <ArrowDownLeft className="w-4 h-4" /> Deposit
          </button>
          <button
            onClick={() => onSubView("withdraw")}
            className="py-2.5 rounded-xl bg-navy text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <ArrowUpRight className="w-4 h-4" /> Withdraw
          </button>
        </div>
      </div>

      {/* Recent Deposits & Withdrawals */}
      <div>
        <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-2.5">Recent Transactions</h3>
        <div className="space-y-2.5">
          {txs.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center text-xs text-slate-400">No transaction history yet.</div>
          ) : (
            txs.map((tx) => (
              <div key={tx.id} className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-xs font-extrabold text-navy">
                    {tx.kind} via {tx.method}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{tx.date}</p>
                </div>
                <div className="text-right">
                  <p className={`text-xs font-extrabold ${tx.kind === "Deposit" ? "text-emerald-600" : "text-navy"}`}>
                    {tx.kind === "Deposit" ? "+" : "-"}
                    {fmtBDT(tx.amt)}
                  </p>
                  <div className="mt-0.5">
                    <StatusBadge status={tx.status} />
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
