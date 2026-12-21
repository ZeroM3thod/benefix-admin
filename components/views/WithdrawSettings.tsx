"use client";

import { useState } from "react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";

/* --- 5.8b WITHDRAW SETTINGS --- */
export default function WithdrawSettings() {
  const { state, updateState, showToast, goBack } = useStore();
  const ws = state.withdrawSettings;
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const [enabled, setEnabled] = useState(ws.manualWithdrawEnabled);
  const [minLimit, setMinLimit] = useState(String(ws.minLimit));
  const [feePercent, setFeePercent] = useState(String(ws.feePercent));
  const [startTime, setStartTime] = useState(ws.startTime);
  const [endTime, setEndTime] = useState(ws.endTime);
  const [activeDays, setActiveDays] = useState<string[]>(ws.activeDays);

  const toggleDay = (day: string) => {
    setActiveDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    updateState((draft) => {
      draft.withdrawSettings = {
        manualWithdrawEnabled: enabled,
        minLimit: Number(minLimit),
        feePercent: Number(feePercent),
        startTime,
        endTime,
        activeDays,
      };
    });
    showToast("Withdrawal settings saved", "success");
    goBack();
  };

  return (
    <div className="pb-10 animate-view">
      <TopAppBar title="Withdrawal Settings" />
      <form onSubmit={save} className="p-4 space-y-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-navy">Manual Withdraw Switch</h3>
            <p className="text-[11px] text-slate-500">Allow users to submit withdrawal requests</p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-12 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-6 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
          </label>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Minimum Withdrawal Limit (BDT)</label>
            <input
              type="number"
              min={1}
              required
              value={minLimit}
              onChange={(e) => setMinLimit(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Withdrawal Fee (%)</label>
            <input
              type="number"
              min={0}
              max={50}
              step={0.1}
              required
              value={feePercent}
              onChange={(e) => setFeePercent(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Window Start Time</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Window End Time</label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">Active Payout Days</label>
            <div className="flex flex-wrap gap-2">
              {days.map((day) => {
                const checked = activeDays.includes(day);
                return (
                  <label key={day} className="cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDay(day)}
                      className="peer sr-only"
                    />
                    <span className="inline-block px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 bg-slate-50 text-slate-500 peer-checked:bg-brand peer-checked:text-white peer-checked:border-brand transition">
                      {day}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="w-full py-3.5 rounded-xl bg-navy hover:bg-navy-light text-white text-sm font-bold shadow-lg shadow-navy/20 transition"
        >
          Save Settings
        </button>
      </form>
    </div>
  );
}
