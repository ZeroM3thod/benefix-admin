"use client";

import { useEffect, useState } from "react";
import { UserPlus, Gift } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import { api } from "@/lib/api";
import { fmtBDT } from "@/lib/helpers";

/* --- 5.11 CASHBACK — real rules + payment history (shared database) --- */
type CashbackInfo = {
  ok: true;
  rules: {
    key: string;
    label: string;
    percent: number;
    minAmount: number;
    maxCashback: number;
    active: boolean;
  }[];
  history: {
    id: string;
    type: string;
    amount: number;
    userName: string;
    phone: string;
    createdAt: string;
  }[];
};

export default function Cashback() {
  const { openCashbackModal, showToast, rerender } = useStore();
  const info = useApi<CashbackInfo>("admin_cashback", "/api/admin/cashback");

  const [ruleDraft, setRuleDraft] = useState<Record<string, { percent: string; minAmount: string; maxCashback: string }>>({});
  const [savingRule, setSavingRule] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (loaded || !info.data?.ok) return;
    setLoaded(true);
    const draft: Record<string, { percent: string; minAmount: string; maxCashback: string }> = {};
    for (const r of info.data.rules) {
      draft[r.key] = { percent: String(r.percent), minAmount: String(r.minAmount), maxCashback: String(r.maxCashback) };
    }
    setRuleDraft(draft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info.data, loaded]);

  const saveRule = async (key: string) => {
    const d = ruleDraft[key];
    if (!d || savingRule) return;
    setSavingRule(key);
    try {
      await api(`/admin/cashback-rules/${key}`, {
        method: "PUT",
        body: {
          percent: Number(d.percent),
          minAmount: Number(d.minAmount),
          maxCashback: Number(d.maxCashback),
          active: true,
        },
      });
      showToast("Cashback rule updated", "success");
      rerender();
      void info.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save the rule.", "error");
    } finally {
      setSavingRule(null);
    }
  };

  const fmtDateTime = (iso: string) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return (
      d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) +
      ", " +
      d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
    );
  };

  const rules = info.data?.rules ?? [];
  const history = info.data?.history ?? [];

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

        {/* Cashback Rules (auto-credited: recharge %, package buying %) */}
        <div>
          <h2 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-3">Cashback Rules (Auto)</h2>
          <div className="space-y-2.5">
            {rules
              .filter((r) => r.key !== "upline")
              .map((r) => {
                const d = ruleDraft[r.key] ?? { percent: String(r.percent), minAmount: String(r.minAmount), maxCashback: String(r.maxCashback) };
                return (
                  <div key={r.key} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-extrabold text-navy">{r.label}</h3>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${r.active ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-slate-100 text-slate-500 border border-slate-200"}`}>
                        {r.active ? "Active" : "Off"}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[10px] font-semibold text-slate-400 block">Percent %</label>
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          value={d.percent}
                          onChange={(e) => setRuleDraft((prev) => ({ ...prev, [r.key]: { ...d, percent: e.target.value } }))}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-slate-400 block">Min Amount</label>
                        <input
                          type="number"
                          min={0}
                          value={d.minAmount}
                          onChange={(e) => setRuleDraft((prev) => ({ ...prev, [r.key]: { ...d, minAmount: e.target.value } }))}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-slate-400 block">Cap (0 = ∞)</label>
                        <input
                          type="number"
                          min={0}
                          value={d.maxCashback}
                          onChange={(e) => setRuleDraft((prev) => ({ ...prev, [r.key]: { ...d, maxCashback: e.target.value } }))}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
                        />
                      </div>
                    </div>
                    <button
                      onClick={() => saveRule(r.key)}
                      disabled={savingRule === r.key}
                      className="w-full py-2 rounded-xl bg-navy text-white text-xs font-bold hover:bg-navy-light disabled:opacity-60 transition"
                    >
                      {savingRule === r.key ? "Saving…" : "Save Rule"}
                    </button>
                  </div>
                );
              })}
          </div>
        </div>

        {/* Recent Cashback History (real payments) */}
        <div>
          <h2 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-3">Recent Cashback History</h2>
          <div className="space-y-2.5">
            {info.loading && history.length === 0 ? (
              <div className="bg-white rounded-2xl p-6 text-center text-xs text-slate-400">Loading history…</div>
            ) : history.length === 0 ? (
              <div className="bg-white rounded-2xl p-6 text-center text-xs text-slate-400">No cashback payouts yet.</div>
            ) : (
              history.map((cb) => (
                <div key={cb.id} className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-xs flex items-center justify-between">
                  <div>
                    <p className="text-xs font-extrabold text-navy">
                      {cb.userName} <span className="text-slate-400 font-medium">({cb.phone})</span>
                    </p>
                    <p className="text-[11px] font-semibold text-brand mt-0.5">{cb.type}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">{fmtDateTime(cb.createdAt)}</p>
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
