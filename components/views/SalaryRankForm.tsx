"use client";

import { useEffect, useState } from "react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import { api } from "@/lib/api";

/* --- 5.10b RANK FORM (Add / Edit) — saved to the database --- */
type Rank = {
  id: number;
  name: string;
  targetDeposit: number;
  cashReward: number;
  monthlySalary: number;
};

type RanksResponse = { ok: true; items: Rank[] };

export default function SalaryRankForm({ rankId }: { rankId: string | null }) {
  const { showToast, goBack } = useStore();
  const ranks = useApi<RanksResponse>("admin_ranks", "/api/admin/ranks");
  const existing = rankId ? (ranks.data?.items ?? []).find((r) => String(r.id) === rankId) || null : null;

  const [name, setName] = useState("");
  const [targetDeposit, setTargetDeposit] = useState("");
  const [cashReward, setCashReward] = useState("");
  const [monthlySalary, setMonthlySalary] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);

  /* Fill the form once the rank data is available. */
  useEffect(() => {
    if (!existing || loadedId === rankId) return;
    setLoadedId(rankId);
    setName(existing.name);
    setTargetDeposit(String(existing.targetDeposit));
    setCashReward(String(existing.cashReward));
    setMonthlySalary(String(existing.monthlySalary));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing, rankId]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const body = {
        name: name.trim(),
        targetDeposit: Number(targetDeposit),
        cashReward: Number(cashReward),
        monthlySalary: Number(monthlySalary),
        active: true,
      };
      if (existing) {
        await api(`/admin/ranks/${existing.id}`, { method: "PUT", body });
        showToast("Rank updated", "success");
      } else {
        await api("/admin/ranks", { method: "POST", body });
        showToast("New rank added", "success");
      }
      goBack();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save the rank.", "error");
    } finally {
      setSaving(false);
    }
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
          disabled={saving}
          className="w-full py-3.5 rounded-xl bg-navy hover:bg-navy-light text-white text-sm font-bold shadow-lg shadow-navy/20 transition disabled:opacity-60"
        >
          {saving ? "Saving…" : existing ? "Update Rank" : "Create Rank"}
        </button>
      </form>
    </div>
  );
}
