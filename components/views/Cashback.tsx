"use client";

import { UserPlus, Gift } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";
import { fmtBDT } from "@/lib/helpers";

/* --- 5.11 CASHBACK PAGE (ONLY EXCEPTION WITH CENTERED MODAL POPUP) --- */
export default function Cashback() {
  const { state, openCashbackModal } = useStore();

  return (
    <div className="pb-10 animate-view">
      <TopAppBar title="Instant Cashback" />

      <div className="p-4 space-y-5">
        <div className="grid grid-cols-1 gap-3">
          <button
            onClick={() => openCashbackModal("Upline Cashback", 120)}
            className="bg-gradient-to-r from-navy to-navy-light text-white rounded-2xl p-5 shadow-md flex items-center justify-between active:scale-[0.99] transition text-left"
          >
            <div>
              <span className="px-2.5 py-0.5 rounded-full bg-brand/30 text-sky-200 text-[10px] font-bold uppercase tracking-wider">
                Instant Bonus
              </span>
              <h3 className="text-base font-extrabold mt-2">Upline Cashback (120 BDT)</h3>
              <p className="text-xs text-slate-300 mt-0.5">Credit 120 BDT directly to member Main Wallet</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
              <UserPlus className="w-6 h-6 text-brand" />
            </div>
          </button>

          <button
            onClick={() => openCashbackModal("Member Recharge Cashback", 100)}
            className="bg-gradient-to-r from-brand to-sky-600 text-white rounded-2xl p-5 shadow-md flex items-center justify-between active:scale-[0.99] transition text-left"
          >
            <div>
              <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold uppercase tracking-wider">
                Deposit Reward
              </span>
              <h3 className="text-base font-extrabold mt-2">Member Recharge Cashback (100 BDT)</h3>
              <p className="text-xs text-sky-100 mt-0.5">Credit 100 BDT directly to member Main Wallet</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <Gift className="w-6 h-6 text-white" />
            </div>
          </button>
        </div>

        {/* Recent Cashback History */}
        <div>
          <h2 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-3">Recent Cashback History</h2>
          <div className="space-y-2.5">
            {state.cashbackHistory.length === 0 ? (
              <div className="bg-white rounded-2xl p-6 text-center text-xs text-slate-400">No cashback payouts yet.</div>
            ) : (
              state.cashbackHistory.map((cb) => (
                <div key={cb.id} className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-xs flex items-center justify-between">
                  <div>
                    <p className="text-xs font-extrabold text-navy">
                      {cb.userName} <span className="text-slate-400 font-medium">({cb.phone})</span>
                    </p>
                    <p className="text-[11px] font-semibold text-brand mt-0.5">{cb.type}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">{cb.dateTime}</p>
                  </div>
                  <span className="px-3 py-1 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-extrabold border border-emerald-100">
                    +{fmtBDT(cb.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
