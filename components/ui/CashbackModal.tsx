"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useStore } from "@/lib/store";
import { api } from "@/lib/api";
import { fmtBDT } from "@/lib/helpers";

/* Cashback modal — the ONLY permitted modal in the entire app
   (openCashbackModal/closeCashbackModal/submitCashbackModal in the original). */
export default function CashbackModal() {
  const { cashbackModal, closeCashbackModal, showToast } = useStore();
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPhone("");
    setError("");
  }, [cashbackModal?.typeLabel, cashbackModal?.amount]);

  if (!cashbackModal) return null;
  const { typeLabel, amount } = cashbackModal;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      /* find the real member by phone in the shared database */
      const search = await api<{ ok: true; items: { id: number; phone: string; name: string }[] }>(
        `/admin/users?search=${encodeURIComponent(phone.trim())}`
      );
      const target = (search.items ?? []).find((u) => u.phone === phone.trim());
      if (!target) {
        setError(`No BENEFIX member found with phone "${phone}".`);
        return;
      }
      /* Upline Cashback -> 'upline' rule; recharge-type labels -> 'recharge' */
      const ruleKey = typeLabel.toLowerCase().includes("upline")
        ? "upline"
        : typeLabel.toLowerCase().includes("package")
          ? "package"
          : "recharge";
      await api("/admin/cashback/credit", {
        method: "POST",
        body: { userId: target.id, ruleKey, amount, note: typeLabel },
      });
      closeCashbackModal();
      showToast(`${fmtBDT(amount)} credited to ${target.name}'s Main Wallet`, "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not credit the cashback.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-navy/60 backdrop-blur-xs flex items-center justify-center p-4 animate-view">
      <div className="bg-white w-full max-w-[380px] rounded-2xl p-5 shadow-2xl border border-slate-100">
        <div className="flex items-center justify-between mb-3">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-brand">{typeLabel}</span>
            <h3 className="text-base font-extrabold text-navy">Send {fmtBDT(amount)}</h3>
          </div>
          <button
            onClick={closeCashbackModal}
            className="w-8 h-8 rounded-xl bg-slate-100 text-slate-500 hover:text-navy flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">User Phone Number</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 01711234567"
              className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>
          {error ? (
            <div className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {error}
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={closeCashbackModal}
              className="py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="py-2.5 rounded-xl bg-navy text-white text-xs font-bold hover:bg-navy-light disabled:opacity-60"
            >
              Send {amount} BDT
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
