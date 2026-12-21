"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtBDT, getUserByPhone, nowFormatted } from "@/lib/helpers";

/* Cashback modal — the ONLY permitted modal in the entire app
   (openCashbackModal/closeCashbackModal/submitCashbackModal in the original). */
export default function CashbackModal() {
  const { cashbackModal, closeCashbackModal, updateState, showToast, state } = useStore();
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setPhone("");
    setError("");
  }, [cashbackModal?.typeLabel, cashbackModal?.amount]);

  if (!cashbackModal) return null;
  const { typeLabel, amount } = cashbackModal;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const user = getUserByPhone(state, phone);
    if (!user) {
      setError(`No BENEFIX member found with phone "${phone}".`);
      return;
    }
    updateState((draft) => {
      const u = draft.users.find((x) => x.id === user.id);
      if (u) u.mainBalance = Number(u.mainBalance) + Number(amount);
      draft.cashbackHistory.unshift({
        id: "CB-" + Date.now(),
        type: typeLabel,
        amount,
        userId: user.id,
        userName: user.name,
        phone: user.phone,
        dateTime: nowFormatted(),
      });
    });
    closeCashbackModal();
    showToast(`${fmtBDT(amount)} credited to ${user.name}'s Main Wallet`, "success");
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
              className="py-2.5 rounded-xl bg-navy text-white text-xs font-bold hover:bg-navy-light"
            >
              Send {amount} BDT
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
