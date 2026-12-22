"use client";

import { Award, Plus, Banknote, CalendarCheck, ChevronRight } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import { api } from "@/lib/api";
import { fmtBDT } from "@/lib/helpers";

/* --- 5.10 SALARY & RANK MANAGEMENT — real ranks + live pending counts --- */
type Rank = {
  id: number;
  name: string;
  targetDeposit: number;
  cashReward: number;
  monthlySalary: number;
  active: boolean;
};

type RanksResponse = { ok: true; items: Rank[] };
type AppsResponse = { ok: true; items: { id: string; status: string }[] };

export default function SalaryMain() {
  const { ui, setUi, rerender, showToast, navigate } = useStore();
  const ranks = useApi<RanksResponse>("admin_ranks", "/api/admin/ranks");
  const cashApps = useApi<AppsResponse>("admin_apps_reward_pending", "/api/admin/salary-apps?type=reward&status=Pending");
  const monthlyApps = useApi<AppsResponse>("admin_apps_salary_pending", "/api/admin/salary-apps?type=salary&status=Pending");

  const items = ranks.data?.items ?? [];
  const pendingCash = (cashApps.data?.items ?? []).length;
  const pendingMonthly = (monthlyApps.data?.items ?? []).length;

  const requestDelete = (id: number) => {
    setUi({ pendingDeleteId: String(id) });
    rerender();
  };

  const deleteRank = async (rankId: number) => {
    try {
      await api(`/admin/ranks/${rankId}`, { method: "DELETE" });
      setUi({ pendingDeleteId: null });
      showToast("Rank removed", "info");
      rerender();
      void ranks.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete the rank.", "error");
    }
  };

  return (
    <div className="pb-10 animate-view">
      <TopAppBar title="Salary & Ranks" />

      <div className="p-4 space-y-5">
        {/* Top Section: Rank & Reward Settings */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">Rank &amp; Reward Settings</h2>
            <button
              onClick={() => navigate("salary-rank-form", { id: null })}
              className="px-3 py-1.5 rounded-xl bg-brand text-white text-xs font-bold flex items-center gap-1 shadow-xs hover:bg-brand-dark transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add New Rank</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {ranks.loading && items.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center text-xs font-semibold text-slate-400 border border-slate-100">
                Loading ranks…
              </div>
            ) : items.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center text-xs font-semibold text-slate-400 border border-slate-100">
                No ranks yet — add the first one.
              </div>
            ) : (
              items.map((r) => {
                const confirmDel = ui.pendingDeleteId === String(r.id);
                return (
                  <div key={r.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                          <Award className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-extrabold text-navy">{r.name}</h3>
                          <p className="text-[11px] text-slate-500">
                            L1 Deposit Target: <span className="font-bold text-navy">{fmtBDT(r.targetDeposit)}</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => navigate("salary-rank-form", { id: String(r.id) })}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-navy transition"
                        >
                          Edit
                        </button>
                        {confirmDel ? (
                          <button
                            onClick={() => deleteRank(r.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold"
                          >
                            Confirm?
                          </button>
                        ) : (
                          <button
                            onClick={() => requestDelete(r.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-600 text-xs font-bold hover:bg-rose-100"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 bg-slate-50 rounded-xl p-2.5 border border-slate-100 text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400 font-semibold block">Cash Reward</span>
                        <span className="font-extrabold text-emerald-600">{fmtBDT(r.cashReward)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-semibold block">Monthly Salary</span>
                        <span className="font-extrabold text-brand">{fmtBDT(r.monthlySalary)}</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Bottom Section: 2 Large Navigation Buttons */}
        <div>
          <h2 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-3">Applications &amp; Payouts</h2>
          <div className="space-y-3">
            <button
              onClick={() => navigate("salary-apps", { type: "cash" })}
              className="w-full bg-white hover:bg-sky-50/40 rounded-2xl p-4 border border-slate-100 shadow-xs flex items-center justify-between transition text-left"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <Banknote className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-navy">Cash Reward Applications</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{pendingCash} pending rank achievement claims</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400" />
            </button>

            <button
              onClick={() => navigate("salary-apps", { type: "monthly" })}
              className="w-full bg-white hover:bg-sky-50/40 rounded-2xl p-4 border border-slate-100 shadow-xs flex items-center justify-between transition text-left"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <CalendarCheck className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-navy">Monthly Salary Applications</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{pendingMonthly} pending monthly salary claims</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
