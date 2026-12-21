"use client";

import { useState } from "react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";

/* --- 5.10b RANK FORM (Add / Edit) --- */
export default function SalaryRankForm({ rankId }: { rankId: string | null }) {
  const { state, updateState, showToast, goBack } = useStore();
  const existing = rankId ? state.ranks.find((r) => r.id === rankId) || null : null;

  const [name, setName] = useState(existing?.name ?? "");
  const [targetDeposit, setTargetDeposit] = useState(existing ? String(existing.targetDeposit) : "");
  const [cashReward, setCashReward] = useState(existing ? String(existing.cashReward) : "");
  const [monthlySalary, setMonthlySalary] = useState(existing ? String(existing.monthlySalary) : "");

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      name: name.trim(),
      targetDeposit: Number(targetDeposit),
      cashReward: Number(cashReward),
      monthlySalary: Number(monthlySalary),
    };
    updateState((draft) => {
      if (existing) {
        const idx = draft.ranks.findIndex((r) => r.id === existing.id);
        if (idx !== -1) draft.ranks[idx] = { ...draft.ranks[idx], ...data };
      } else {
        draft.ranks.push({ id: "RNK-" + Date.now(), ...data });
      }
    });
    showToast(existing ? "Rank updated" : "New rank added", "success");
    goBack();
  };

  return (
    <div className="pb-10 animate-view">
      <TopAppBar title={existing ? `Edit Rank: ${existing.name}` : "Add New Rank"} />
      <form onSubmit={save} className="p-4 space-y-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Rank Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Keystone, Sovereign"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">1st Level Deposit Target (BDT)</label>
            <input
              type="number"
              min={0}
              required
              value={targetDeposit}
              onChange={(e) => setTargetDeposit(e.target.value)}
              placeholder="e.g. 50000"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Cash Reward Amount (BDT)</label>
            <input
              type="number"
              min={0}
              required
              value={cashReward}
              onChange={(e) => setCashReward(e.target.value)}
              placeholder="e.g. 2500"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Monthly Salary Amount (BDT)</label>
            <input
              type="number"
              min={0}
              required
              value={monthlySalary}
              onChange={(e) => setMonthlySalary(e.target.value)}
              placeholder="e.g. 4000"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          className="w-full py-3.5 rounded-xl bg-navy hover:bg-navy-light text-white text-sm font-bold shadow-lg shadow-navy/20 transition"
        >
          {existing ? "Update Rank" : "Create Rank"}
        </button>
      </form>
    </div>
  );
}
