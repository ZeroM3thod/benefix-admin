"use client";

import { useEffect, useState } from "react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import { api } from "@/lib/api";

/* --- 5.12b SUPPORT TEAM FORM — saved to the database --- */
type SupportResponse = {
  ok: true;
  official: { title: string; btnText: string; url: string };
  teams: { id: number; name: string; role: string; contact: string; hours: string; active: boolean }[];
};

export default function SupportTeamForm({ teamId }: { teamId: string | null }) {
  const { showToast, goBack } = useStore();
  const support = useApi<SupportResponse>("admin_support", "/api/admin/support");
  const existing = teamId ? (support.data?.teams ?? []).find((t) => String(t.id) === teamId) || null : null;

  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [contact, setContact] = useState("");
  const [hours, setHours] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);

  useEffect(() => {
    if (!existing || loadedId === teamId) return;
    setLoadedId(teamId);
    setName(existing.name);
    setRole(existing.role);
    setContact(existing.contact);
    setHours(existing.hours);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing, teamId]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const body = {
        name: name.trim(),
        role: role.trim(),
        contact: contact.trim(),
        hours: hours.trim(),
        active: true,
      };
      if (existing) {
        await api(`/admin/support-agents/${existing.id}`, { method: "PUT", body });
        showToast("Support team updated", "success");
      } else {
        await api("/admin/support-agents", { method: "POST", body });
        showToast("Support team added", "success");
      }
      goBack();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save the team.", "error");
    } finally {
      setSaving(false);
    }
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
          disabled={saving}
          className="w-full py-3.5 rounded-xl bg-navy hover:bg-navy-light text-white text-sm font-bold shadow-lg shadow-navy/20 transition disabled:opacity-60"
        >
          {saving ? "Saving…" : existing ? "Save Team Changes" : "Add Support Team"}
        </button>
      </form>
    </div>
  );
}
