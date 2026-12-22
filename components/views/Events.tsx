"use client";

import { Plus } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { StatusBadge } from "@/components/ui/Badges";
import EventBanner from "@/components/ui/EventBanner";
import { useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import { api } from "@/lib/api";

/* --- 5.13 EVENTS & CIRCULARS — real events incl. banner uploads --- */
type DbEvent = {
  id: number;
  title: string;
  description: string;
  circularCode: string;
  startDate: string;
  status: string;
  bannerPreset: string;
  bannerImage: string | null;
  box1Label: string;
  box1Value: string;
  box2Label: string;
  box2Value: string;
  active: boolean;
};

type EventsResponse = { ok: true; items: DbEvent[] };

export default function Events() {
  const { ui, setUi, rerender, showToast, navigate } = useStore();
  const { data, loading, refresh } = useApi<EventsResponse>("admin_events", "/api/admin/events");

  const mapped = (data?.items ?? []).map((ev) => ({
    id: String(ev.id),
    title: ev.title,
    description: ev.description,
    circularCode: ev.circularCode,
    startDate: ev.startDate,
    status: ev.status,
    bannerPreset: ev.bannerPreset,
    bannerImage: ev.bannerImage || "",
    box1Label: ev.box1Label,
    box1Value: ev.box1Value,
    box2Label: ev.box2Label,
    box2Value: ev.box2Value,
  }));

  const counts = {
    Ongoing: mapped.filter((e) => e.status === "Ongoing" || e.status === "Upcoming").length,
    Ended: mapped.filter((e) => e.status === "Ended").length,
  };
  const list = mapped.filter((e) =>
    ui.eventTab === "Ended" ? e.status === "Ended" : e.status === "Ongoing" || e.status === "Upcoming"
  );

  const openEventForm = (eventId: string | null) => {
    const existing = eventId ? mapped.find((e) => e.id === eventId) || null : null;
    const draft = existing
      ? { ...existing }
      : {
          id: null,
          title: "",
          description: "",
          circularCode: "CIR-2026-06",
          startDate: new Date().toISOString().slice(0, 10),
          status: "Ongoing",
          bannerPreset: "navy-blue",
          bannerImage: "",
          box1Label: "New Member Bonus",
          box1Value: "100 BDT",
          box2Label: "Upline Reward",
          box2Value: "120 BDT",
        };
    setUi({ eventFormDraft: draft, pendingDeleteId: null });
    navigate("event-form", {});
  };

  const toggleEventStatus = async (evId: string) => {
    const ev = mapped.find((x) => x.id === evId);
    if (!ev) return;
    const newStatus = ev.status === "Ended" ? "Ongoing" : "Ended";
    try {
      await api(`/admin/events/${evId}`, { method: "PUT", body: { ...ev, status: newStatus } });
      showToast(`Event marked as ${newStatus}`);
      rerender();
      void refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update the event.", "error");
    }
  };

  const deleteEvent = async (evId: string) => {
    try {
      await api(`/admin/events/${evId}`, { method: "DELETE" });
      setUi({ pendingDeleteId: null });
      showToast("Event deleted");
      rerender();
      void refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete the event.", "error");
    }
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
          {loading && mapped.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-xs font-semibold text-slate-400 border border-slate-100">
              Loading events…
            </div>
          ) : list.length === 0 ? (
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
