"use client";

import { useState } from "react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";

/* --- 5.12b SUPPORT TEAM FORM (Add / Edit) --- */
export default function SupportTeamForm({ teamId }: { teamId: string | null }) {
  const { state, updateState, showToast, goBack } = useStore();
  const existing = teamId ? state.supportConfig.teams.find((t) => t.id === teamId) || null : null;

  const [name, setName] = useState(existing?.name ?? "");
  const [role, setRole] = useState(existing?.role ?? "");
  const [contact, setContact] = useState(existing?.contact ?? "");
  const [hours, setHours] = useState(existing?.hours ?? "");

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      name: name.trim(),
      role: role.trim(),
      contact: contact.trim(),
      hours: hours.trim(),
    };
    updateState((draft) => {
      if (existing) {
        const idx = draft.supportConfig.teams.findIndex((t) => t.id === existing.id);
        if (idx !== -1) draft.supportConfig.teams[idx] = { ...draft.supportConfig.teams[idx], ...data };
      } else {
        draft.supportConfig.teams.push({ id: "SUP-" + Date.now(), ...data });
      }
    });
    showToast(existing ? "Support team updated" : "Support team added", "success");
    goBack();
  };

  return (
    <div className="pb-10 animate-view">
      <TopAppBar title={existing ? "Edit Support Team" : "Add Support Team"} />
      <form onSubmit={save} className="p-4 space-y-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Team Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Withdrawal Manager"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Role / Subtitle</label>
            <input
              type="text"
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Payout & Bank Clearance"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Support Link / Handle</label>
            <input
              type="text"
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="https://t.me/..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Active Hours</label>
            <input
              type="text"
              required
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              placeholder="e.g. 09:00 AM - 10:00 PM"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          className="w-full py-3.5 rounded-xl bg-navy hover:bg-navy-light text-white text-sm font-bold shadow-lg shadow-navy/20 transition"
        >
          {existing ? "Save Team Changes" : "Add Support Team"}
        </button>
      </form>
    </div>
  );
}
