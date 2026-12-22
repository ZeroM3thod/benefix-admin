"use client";

import { useEffect, useState } from "react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import { api } from "@/lib/api";

/* --- 5.8b WITHDRAW SETTINGS — live from the database (PUT /api/admin/settings) --- */
type SettingsResponse = {
  ok: true;
  withdraw: {
    minLimit: number;
    feePercent: number;
    startTime: string;
    endTime: string;
    activeDays: string[];
    manualWithdrawEnabled: boolean;
    scheduleDaysLabel: string;
    allowedHoursLabel: string;
    posterLockSeconds: number;
  };
  refer: { level1: number; level2: number; level3: number };
};

export default function WithdrawSettings() {
  const { showToast, goBack } = useStore();
  const { data } = useApi<SettingsResponse>("admin_settings", "/api/admin/settings");
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const [enabled, setEnabled] = useState(true);
  const [minLimit, setMinLimit] = useState("500");
  const [feePercent, setFeePercent] = useState("0");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("21:00");
  const [activeDays, setActiveDays] = useState<string[]>(days);
  const [saving, setSaving] = useState(false);

  /* Fill the form once the real settings arrive. */
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (loaded || !data?.ok) return;
    setLoaded(true);
    const w = data.withdraw;
    setEnabled(w.manualWithdrawEnabled);
    setMinLimit(String(w.minLimit));
    setFeePercent(String(w.feePercent));
    setStartTime(w.startTime);
    setEndTime(w.endTime);
    setActiveDays(Array.isArray(w.activeDays) ? w.activeDays : days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, loaded]);

  const toggleDay = (day: string) => {
    setActiveDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !data?.ok) return;
    setSaving(true);
    try {
      await api("/admin/settings", {
        method: "PUT",
        body: {
          withdraw: {
            manualWithdrawEnabled: enabled,
            minLimit: Number(minLimit),
            feePercent: Number(feePercent),
            startTime,
            endTime,
            activeDays,
            scheduleDaysLabel: data.withdraw.scheduleDaysLabel,
            allowedHoursLabel: data.withdraw.allowedHoursLabel,
            posterLockSeconds: data.withdraw.posterLockSeconds,
          },
          refer: data.refer,
        },
      });
      showToast("Withdrawal settings saved", "success");
      goBack();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save the settings.", "error");
    } finally {
      setSaving(false);
    }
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
