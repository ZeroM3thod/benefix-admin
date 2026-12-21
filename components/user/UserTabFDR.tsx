"use client";

import { useRef } from "react";
import { useStore } from "@/lib/store";
import { fmtBDT } from "@/lib/helpers";
import { FDR_PACKAGES } from "@/lib/data";
import { StatusBadge } from "@/components/ui/Badges";
import type { User } from "@/lib/types";

/* --- User Tab: Fixed Deposit --- */
export default function UserTabFDR({ user }: { user: User }) {
  const { updateState, rerender, showToast } = useStore();
  const locks = user.fdrLocks || [];
  const amountRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const invest = (pkgId: string) => {
    const pkg = FDR_PACKAGES.find((p) => p.id === pkgId);
    if (!pkg) return;
    if (user.status === "Hold") {
      showToast("Account on Hold — Investment restricted", "error");
      return;
    }
    const amt = Number(amountRefs.current[pkgId]?.value);
    if (isNaN(amt) || amt < pkg.minAmount) {
      showToast(`Minimum investment for ${pkg.name} is ${fmtBDT(pkg.minAmount)}`, "error");
      return;
    }
    if (Number(user.mainBalance) < amt) {
      showToast("Insufficient Main Balance", "error");
      return;
    }
    updateState((draft) => {
      const u = draft.users.find((x) => x.id === user.id);
      if (!u) return;
      u.mainBalance -= amt;
      u.fdrBalance += amt;
      const start = new Date();
      const mat = new Date(start.getTime() + pkg.durationDays * 86400000);
      u.fdrLocks = u.fdrLocks || [];
      u.fdrLocks.unshift({
        id: "FDR-" + Date.now(),
        planName: pkg.name,
        amount: amt,
        profitRate: pkg.profitRate,
        startDate: start.toISOString().slice(0, 10),
        maturityDate: mat.toISOString().slice(0, 10),
        status: "Locked",
      });
    });
    showToast(`Locked ${fmtBDT(amt)} in ${pkg.name}`, "success");
    rerender();
  };

  return (
    <div className="p-4 space-y-5">
      <div className="bg-gradient-to-br from-navy to-indigo-900 text-white rounded-2xl p-5 shadow-md">
        <p className="text-[11px] text-indigo-200 font-semibold uppercase tracking-wider">Total Locked FDR</p>
        <h2 className="text-2xl font-extrabold mt-1">{fmtBDT(user.fdrBalance)}</h2>
        <p className="text-xs text-slate-300 mt-1">{locks.length} active fixed deposit certificates</p>
      </div>

      {/* Active Locked Packages */}
      <div>
        <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-3">My Locked FDR Packages</h3>
        <div className="space-y-2.5">
          {locks.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center text-xs text-slate-400 border border-slate-100">
              No locked FDR packages yet.
            </div>
          ) : (
            locks.map((f) => (
              <div key={f.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-extrabold text-navy">{f.planName}</h4>
                  <StatusBadge status={f.status} />
                </div>
                <div className="grid grid-cols-3 gap-2 bg-slate-50 rounded-xl p-2.5 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Principal</span>
                    <span className="font-extrabold text-navy">{fmtBDT(f.amount)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Yield</span>
                    <span className="font-extrabold text-emerald-600">+{f.profitRate}%</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Maturity</span>
                    <span className="font-bold text-slate-700">{f.maturityDate}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Invest in New FDR Plan */}
      <div>
        <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-3">Available FDR Plans</h3>
        <div className="space-y-3">
          {FDR_PACKAGES.map((pkg) => (
            <div key={pkg.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h4 className="text-sm font-extrabold text-navy">{pkg.name}</h4>
                  <p className="text-[11px] text-slate-500">
                    Duration: {pkg.durationDays} Days • Min: {fmtBDT(pkg.minAmount)}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-extrabold">
                  +{pkg.profitRate}%
                </span>
              </div>
              <div className="flex gap-2 mt-3">
                <input
                  ref={(el) => {
                    amountRefs.current[pkg.id] = el;
                  }}
                  type="number"
                  min={pkg.minAmount}
                  placeholder={`Amount (Min ${pkg.minAmount})`}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
                />
                <button
                  onClick={() => invest(pkg.id)}
                  className="px-4 py-2 rounded-xl bg-navy text-white text-xs font-bold hover:bg-navy-light transition"
                >
                  Lock FDR
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
