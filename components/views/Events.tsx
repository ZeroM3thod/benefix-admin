"use client";

import { Plus } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { StatusBadge } from "@/components/ui/Badges";
import EventBanner from "@/components/ui/EventBanner";
import { useStore } from "@/lib/store";

/* --- 5.13 EVENTS & CIRCULARS --- */
export default function Events() {
  const { state, ui, setUi, updateState, rerender, showToast, navigate } = useStore();

  const counts = {
    Ongoing: state.events.filter((e) => e.status === "Ongoing").length,
    Ended: state.events.filter((e) => e.status === "Ended").length,
  };
  const list = state.events.filter((e) => e.status === ui.eventTab);

  const openEventForm = (eventId: string | null) => {
    const existing = eventId ? state.events.find((e) => e.id === eventId) || null : null;
    const draft = existing
      ? { ...existing }
      : {
          id: null,
          title: "",
          description: "",
          circularCode: "CIR-2026-06",
          startDate: "2026-12-21",
          status: "Ongoing",
          bannerPreset: "navy-blue",
          bannerImage: "",
          box1Label: "New Member Bonus",
          box1Value: "100 BDT",
          box2Label: "Upline Reward",
          box2Value: "120 BDT",
        };
    setUi({ eventFormDraft: draft, pendingDeleteId: null });
    navigate("event-form", { eventId });
  };

  const toggleEventStatus = (eventId: string) => {
    updateState((draft) => {
      const ev = draft.events.find((x) => x.id === eventId);
      if (!ev) return;
      ev.status = ev.status === "Ongoing" ? "Ended" : "Ongoing";
    });
    const ev = state.events.find((x) => x.id === eventId);
    showToast(`Event marked as ${ev?.status === "Ongoing" ? "Ended" : "Ongoing"}`);
    rerender();
  };

  const deleteEvent = (eventId: string) => {
    updateState((draft) => {
      draft.events = draft.events.filter((x) => x.id !== eventId);
    });
    setUi({ pendingDeleteId: null });
    showToast("Event deleted");
    rerender();
  };

  return (
    <div className="pb-10 animate-view">
      <TopAppBar
        title="Events & Circulars"
        right={
          <button
            onClick={() => openEventForm(null)}
            className="px-3 py-1.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold flex items-center gap-1 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add New Event</span>
          </button>
        }
      />

      <div className="p-4 space-y-4">
        <div className="grid grid-cols-2 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-100 shadow-xs">
          {(["Ongoing", "Ended"] as const).map((tab) => {
            const active = ui.eventTab === tab;
            return (
              <button
                key={tab}
                onClick={() => {
                  setUi({ eventTab: tab });
                  rerender();
                }}
                className={`py-2 rounded-xl text-xs font-bold transition ${active ? "bg-navy text-white shadow-xs" : "text-slate-500 hover:bg-slate-50"}`}
              >
                {tab} ({counts[tab]})
              </button>
            );
          })}
        </div>

        <div className="space-y-4">
          {list.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-xs font-semibold text-slate-400 border border-slate-100">
              No {ui.eventTab.toLowerCase()} events.
            </div>
          ) : (
            list.map((ev) => {
              const confirmDel = ui.pendingDeleteId === ev.id;
              return (
                <div key={ev.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3">
                  <EventBanner ev={ev} />

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-brand">
                        {ev.circularCode} • Starts {ev.startDate}
                      </span>
                      <StatusBadge status={ev.status} />
                    </div>
                    <h3 className="text-sm font-extrabold text-navy mt-1">{ev.title}</h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">{ev.description}</p>
                  </div>

                  {/* 2 Dynamic Highlight Boxes */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-sky-50/70 border border-sky-100 rounded-xl p-2.5">
                      <p className="text-[10px] font-bold text-slate-500">{ev.box1Label}</p>
                      <p className="text-sm font-extrabold text-navy mt-0.5">{ev.box1Value}</p>
                    </div>
                    <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-2.5">
                      <p className="text-[10px] font-bold text-slate-500">{ev.box2Label}</p>
                      <p className="text-sm font-extrabold text-emerald-700 mt-0.5">{ev.box2Value}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                    <button
                      onClick={() => toggleEventStatus(ev.id)}
                      className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-navy transition"
                    >
                      {ev.status === "Ongoing" ? "Mark as Ended" : "Reopen Event"}
                    </button>
                    <button
                      onClick={() => openEventForm(ev.id)}
                      className="px-3.5 py-2 rounded-xl bg-brand-light text-brand text-xs font-bold hover:bg-sky-100 transition"
                    >
                      Edit
                    </button>
                    {confirmDel ? (
                      <button
                        onClick={() => deleteEvent(ev.id)}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
                      >
                        Confirm?
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setUi({ pendingDeleteId: ev.id });
                          rerender();
                        }}
                        className="px-3.5 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold hover:bg-rose-100"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
