"use client";

import { useState } from "react";
import { Radio, Plus } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";

/* --- 5.12 SUPPORT MANAGEMENT PAGE --- */
export default function SupportManage() {
  const { state, ui, setUi, updateState, rerender, showToast, navigate } = useStore();
  const sc = state.supportConfig;

  const [officialTitle, setOfficialTitle] = useState(sc.officialTitle);
  const [officialBtnText, setOfficialBtnText] = useState(sc.officialBtnText);
  const [officialUrl, setOfficialUrl] = useState(sc.officialUrl);

  const saveOfficialChannel = (e: React.FormEvent) => {
    e.preventDefault();
    updateState((draft) => {
      draft.supportConfig.officialTitle = officialTitle.trim();
      draft.supportConfig.officialBtnText = officialBtnText.trim();
      draft.supportConfig.officialUrl = officialUrl.trim();
    });
    showToast("Official channel updated", "success");
  };

  const deleteSupportTeam = (teamId: string) => {
    updateState((draft) => {
      draft.supportConfig.teams = draft.supportConfig.teams.filter((t) => t.id !== teamId);
    });
    setUi({ pendingDeleteId: null });
    showToast("Support team deleted");
    rerender();
  };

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

          <button type="submit" className="w-full py-2.5 rounded-xl bg-navy hover:bg-navy-light text-white text-xs font-bold transition">
            Save Channel Banner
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
            {sc.teams.map((t) => {
              const confirmDel = ui.pendingDeleteId === t.id;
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
                        onClick={() => navigate("support-team-form", { teamId: t.id })}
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
                            setUi({ pendingDeleteId: t.id });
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
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
