"use client";

import { useEffect, useState } from "react";
import { Radio, Plus } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import { api } from "@/lib/api";

/* --- 5.12 SUPPORT MANAGEMENT — real config + teams (shared database) --- */
type SupportResponse = {
  ok: true;
  official: { title: string; btnText: string; url: string };
  teams: { id: number; name: string; role: string; contact: string; hours: string; active: boolean }[];
};

export default function SupportManage() {
  const { ui, setUi, rerender, showToast, navigate } = useStore();
  const support = useApi<SupportResponse>("admin_support", "/api/admin/support");

  const [officialTitle, setOfficialTitle] = useState("");
  const [officialBtnText, setOfficialBtnText] = useState("");
  const [officialUrl, setOfficialUrl] = useState("");
  const [savingCfg, setSavingCfg] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded || !support.data?.ok) return;
    setLoaded(true);
    setOfficialTitle(support.data.official.title);
    setOfficialBtnText(support.data.official.btnText);
    setOfficialUrl(support.data.official.url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [support.data, loaded]);

  const saveOfficialChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCfg) return;
    setSavingCfg(true);
    try {
      await api("/admin/support-config", {
        method: "PUT",
        body: { title: officialTitle.trim(), btnText: officialBtnText.trim(), url: officialUrl.trim() },
      });
      showToast("Official channel updated", "success");
      void support.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save the channel.", "error");
    } finally {
      setSavingCfg(false);
    }
  };

  const deleteSupportTeam = async (teamId: number) => {
    try {
      await api(`/admin/support-agents/${teamId}`, { method: "DELETE" });
      setUi({ pendingDeleteId: null });
      showToast("Support team deleted");
      rerender();
      void support.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete the team.", "error");
    }
  };

  const teams = support.data?.teams ?? [];

  return (
    <div className="pb-10 animate-view">
      <TopAppBar title="Support Management" />

      <div className="p-4 space-y-5">
        {/* Official Channel Card Editor */}
        <form onSubmit={saveOfficialChannel} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-brand flex items-center justify-center">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-navy">Official Channel Banner</h2>
              <p className="text-[11px] text-slate-500">Top card shown in User Support center</p>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Banner Title</label>
            <input
              type="text"
              required
              value={officialTitle}
              onChange={(e) => setOfficialTitle(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Button Text</label>
              <input
                type="text"
                required
                value={officialBtnText}
                onChange={(e) => setOfficialBtnText(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Channel URL</label>
              <input
                type="url"
                required
                value={officialUrl}
                onChange={(e) => setOfficialUrl(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingCfg}
            className="w-full py-2.5 rounded-xl bg-navy hover:bg-navy-light text-white text-xs font-bold transition disabled:opacity-60"
          >
            {savingCfg ? "Saving…" : "Save Channel Banner"}
          </button>
        </form>

        {/* Support Teams List */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">Support Teams</h2>
            <button
              onClick={() => navigate("support-team-form", { teamId: null })}
              className="px-3 py-1.5 rounded-xl bg-brand text-white text-xs font-bold flex items-center gap-1 shadow-xs hover:bg-brand-dark transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Team</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {support.loading && teams.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center text-xs font-semibold text-slate-400 border border-slate-100">
                Loading teams…
              </div>
            ) : teams.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center text-xs font-semibold text-slate-400 border border-slate-100">
                No support teams yet.
              </div>
            ) : (
              teams.map((t) => {
                const confirmDel = ui.pendingDeleteId === String(t.id);
                return (
                  <div key={t.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-navy">{t.name}</h3>
                        <p className="text-[11px] text-slate-500 font-medium">
                          {t.role} • {t.hours}
                        </p>
                        <p className="text-[11px] text-brand font-semibold mt-1 break-all">{t.contact}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => navigate("support-team-form", { id: String(t.id) })}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-xs font-bold text-navy hover:bg-slate-200"
                        >
                          Edit
                        </button>
                        {confirmDel ? (
                          <button
                            onClick={() => deleteSupportTeam(t.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold"
                          >
                            Confirm?
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setUi({ pendingDeleteId: String(t.id) });
                              rerender();
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-600 text-xs font-bold hover:bg-rose-100"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
