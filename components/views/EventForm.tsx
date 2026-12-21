"use client";

import { useRef } from "react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";
import { BANNER_PRESETS } from "@/lib/data";
import type { EventFormDraft, EventItem } from "@/lib/types";

/* --- 5.13b EVENT FORM (Add / Edit, with banner upload / presets) --- */
export default function EventForm() {
  const { ui, setUi, updateState, showToast, goBack } = useStore();
  const d = ui.eventFormDraft;
  const fileRef = useRef<HTMLInputElement>(null);

  if (!d) {
    return (
      <div className="animate-view">
        <TopAppBar title="Add New Event" />
        <div className="p-6 text-center text-xs text-slate-500">No draft. Go back and press &quot;Add New Event&quot;.</div>
      </div>
    );
  }

  const patch = (p: Partial<EventFormDraft>) => setUi({ eventFormDraft: { ...(d as EventFormDraft), ...p } });

  const selectPreset = (presetId: string) => {
    patch({ bannerPreset: presetId, bannerImage: "" });
  };

  const clearBannerImage = () => {
    patch({ bannerImage: "" });
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleImageUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      patch({ bannerImage: String(ev.target?.result ?? "") });
    };
    reader.readAsDataURL(file);
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const draft = d;
    updateState((state) => {
      if (draft.id) {
        const idx = state.events.findIndex((ev) => ev.id === draft.id);
        if (idx !== -1) {
          const prev = state.events[idx];
          state.events[idx] = { ...draft, status: prev.status } as EventItem;
        }
      } else {
        state.events.unshift({ ...draft, id: "EVT-" + Date.now(), status: "Ongoing" } as EventItem);
      }
    });
    showToast(draft.id ? "Event updated" : "New event published", "success");
    goBack();
  };

  return (
    <div className="pb-10 animate-view">
      <TopAppBar title={d.id ? "Edit Event / Circular" : "Add New Event"} />

      <form onSubmit={save} className="p-4 space-y-4">
        {/* Banner Upload / Preset Card */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3">
          <label className="block text-xs font-bold text-slate-700">Poster / Banner Preview</label>
          {d.bannerImage ? (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={d.bannerImage} className="w-full h-36 object-cover rounded-xl" alt="Event banner" />
              <button
                type="button"
                onClick={clearBannerImage}
                className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-navy/80 text-white text-[10px] font-bold"
              >
                Remove Image
              </button>
            </div>
          ) : (
            <div
              style={{ background: (BANNER_PRESETS.find((p) => p.id === d.bannerPreset) || BANNER_PRESETS[0]).css }}
              className="w-full h-28 rounded-xl p-4 flex items-end text-white text-xs font-bold"
            >
              Preset Theme Selected
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1.5">Upload Custom Poster Image</label>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleImageUpload(e.target.files?.[0])}
              className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-brand-light file:text-brand hover:file:bg-sky-100 cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1.5">Or Choose Banner Preset</label>
            <div className="grid grid-cols-4 gap-2">
              {BANNER_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => selectPreset(p.id)}
                  style={{ background: p.css }}
                  className={`h-10 rounded-xl border-2 ${d.bannerPreset === p.id && !d.bannerImage ? "border-navy ring-2 ring-brand" : "border-transparent"} transition`}
                ></button>
              ))}
            </div>
          </div>
        </div>

        {/* Event Details */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Event Title</label>
            <input
              type="text"
              required
              value={d.title}
              onChange={(e) => patch({ title: e.target.value })}
              placeholder="e.g. Year-End Recharge Booster"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              required
              value={d.description}
              onChange={(e) => patch({ description: e.target.value })}
              placeholder="Describe campaign rules and rewards..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-navy focus:bg-white focus:border-brand focus:outline-none"
            ></textarea>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Circular Code</label>
              <input
                type="text"
                required
                value={d.circularCode}
                onChange={(e) => patch({ circularCode: e.target.value })}
                placeholder="CIR-2026-05"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                required
                value={d.startDate}
                onChange={(e) => patch({ startDate: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* 2 Dynamic Highlight Boxes */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3">
          <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">2 Dynamic Highlight Boxes</h3>

          <div className="p-3 rounded-xl bg-sky-50/60 border border-sky-100 space-y-2">
            <p className="text-[11px] font-extrabold text-brand">Left Highlight Box</p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={d.box1Label}
                onChange={(e) => patch({ box1Label: e.target.value })}
                placeholder="Label"
                className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-navy"
              />
              <input
                type="text"
                required
                value={d.box1Value}
                onChange={(e) => patch({ box1Value: e.target.value })}
                placeholder="Value"
                className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-navy"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-100 space-y-2">
            <p className="text-[11px] font-extrabold text-emerald-700">Right Highlight Box</p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={d.box2Label}
                onChange={(e) => patch({ box2Label: e.target.value })}
                placeholder="Label"
                className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-navy"
              />
              <input
                type="text"
                required
                value={d.box2Value}
                onChange={(e) => patch({ box2Value: e.target.value })}
                placeholder="Value"
                className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-navy"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="w-full py-3.5 rounded-xl bg-navy hover:bg-navy-light text-white text-sm font-bold shadow-lg shadow-navy/20 transition"
        >
          {d.id ? "Update Event" : "Publish Event"}
        </button>
      </form>
    </div>
  );
}
