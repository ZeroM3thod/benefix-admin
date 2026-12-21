"use client";

import { useState } from "react";
import { GitBranch } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";

/* --- 5.9 REFER TEAM COMMISSION PAGE --- */
export default function ReferCommission() {
  const { state, updateState, showToast } = useStore();
  const rc = state.referCommission;

  const [level1, setLevel1] = useState(String(rc.level1));
  const [level2, setLevel2] = useState(String(rc.level2));
  const [level3, setLevel3] = useState(String(rc.level3));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    updateState((draft) => {
      draft.referCommission = {
        level1: Number(level1),
        level2: Number(level2),
        level3: Number(level3),
      };
    });
    showToast("Referral commission rates updated", "success");
  };

  return (
    <div className="pb-10 animate-view">
      <TopAppBar title="Refer Team Commission" />
      <form onSubmit={save} className="p-4 space-y-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
              <GitBranch className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-navy">3-Tier Deposit Commission</h2>
              <p className="text-[11px] text-slate-500">Auto-credited to upline Refer Wallet</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Level 1 Commission (%)</label>
            <input
              type="number"
              step={0.1}
              min={0}
              max={100}
              required
              value={level1}
              onChange={(e) => setLevel1(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Level 2 Commission (%)</label>
            <input
              type="number"
              step={0.1}
              min={0}
              max={100}
              required
              value={level2}
              onChange={(e) => setLevel2(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Level 3 Commission (%)</label>
            <input
              type="number"
              step={0.1}
              min={0}
              max={100}
              required
              value={level3}
              onChange={(e) => setLevel3(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          className="w-full py-3.5 rounded-xl bg-navy hover:bg-navy-light text-white text-sm font-bold shadow-lg shadow-navy/20 transition"
        >
          Save Commission Rates
        </button>
      </form>
    </div>
  );
}
