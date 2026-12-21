"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2, Plus } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import { api } from "@/lib/api";
import { downscaleImage } from "@/lib/imageDownscale";

/* --- PACKAGE EDITOR — create / edit every detail of both package types --- */
type Pkg = {
  id: number;
  slug: string;
  name: string;
  type: "fixed" | "range";
  badge: string;
  payoutLabel: string;
  payoutSub: string;
  dailyRate: number | null;
  fixedAmount: number | null;
  minAmount: number | null;
  maxAmount: number | null;
  shortDesc: string;
  features: string[];
  popupNote: string;
  popupImage: string | null;
  active: boolean;
  tiers: { id: number; label: string; days: number; rate: number }[];
};

type PackagesResponse = { ok: true; items: Pkg[] };

type TierRow = { label: string; days: string; rate: string };

const emptyForm = {
  name: "",
  slug: "",
  type: "fixed" as "fixed" | "range",
  badge: "Fixed Lock",
  payoutLabel: "",
  payoutSub: "",
  dailyRate: "2.0",
  fixedAmount: "500",
  minAmount: "5000",
  maxAmount: "200000",
  shortDesc: "",
  featuresText: "",
  popupNote: "",
  active: true,
};

export default function PackageEdit({ id }: { id: string }) {
  const { goBack, showToast, rerender } = useStore();
  const isNew = id === "new";
  const listing = useApi<PackagesResponse>("admin_packages", "/api/admin/packages");

  const [form, setForm] = useState({ ...emptyForm });
  const [tiers, setTiers] = useState<TierRow[]>([
    { label: "7 Days", days: "7", rate: "2.0" },
    { label: "15 Days", days: "15", rate: "2.4" },
    { label: "30 Days", days: "30", rate: "2.8" },
    { label: "3 Months", days: "90", rate: "3.2" },
    { label: "6 Months", days: "180", rate: "3.6" },
    { label: "1 Year", days: "365", rate: "4.0" },
  ]);
  const [popupImage, setPopupImage] = useState<string | null>(null);
  const [existing, setExisting] = useState<Pkg | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [confirmDelText, setConfirmDelText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  /* Load the package when editing an existing one. */
  useEffect(() => {
    if (isNew || listing.loading) return;
    const pkg = listing.data?.items.find((p) => String(p.id) === id) ?? null;
    if (!pkg) return;
    setExisting(pkg);
    setForm({
      name: pkg.name,
      slug: pkg.slug,
      type: pkg.type,
      badge: pkg.badge,
      payoutLabel: pkg.payoutLabel,
      payoutSub: pkg.payoutSub,
      dailyRate: pkg.dailyRate != null ? String(pkg.dailyRate) : "2.0",
      fixedAmount: pkg.fixedAmount != null ? String(pkg.fixedAmount) : "",
      minAmount: pkg.minAmount != null ? String(pkg.minAmount) : "5000",
      maxAmount: pkg.maxAmount != null && pkg.maxAmount > 0 ? String(pkg.maxAmount) : "",
      shortDesc: pkg.shortDesc,
      featuresText: "",
      popupNote: pkg.popupNote,
      active: pkg.active,
    });
    setPopupImage(pkg.popupImage);
    if (pkg.type === "range") {
      setTiers(pkg.tiers.map((t) => ({ label: t.label, days: String(t.days), rate: String(t.rate) })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNew, listing.loading, listing.data, id]);

  const set = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await downscaleImage(file, 900, 0.82);
      setPopupImage(dataUrl);
      showToast("Popup photo ready", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not process the image.", "error");
    }
  };

  const clearPhoto = () => {
    setPopupImage(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      /* Empty terms box on an existing package keeps its current terms. */
      const typed = form.featuresText
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean);
      const features = !isNew && typed.length === 0 ? (existing?.features ?? []) : typed;
      const body = {
        name: form.name,
        slug: form.slug || form.name,
        type: form.type,
        badge: form.badge,
        payoutLabel: form.payoutLabel,
        payoutSub: form.payoutSub,
        dailyRate: form.type === "fixed" ? Number(form.dailyRate) : null,
        fixedAmount: form.type === "fixed" ? Number(form.fixedAmount) : null,
        minAmount: form.type === "range" ? Number(form.minAmount || 0) : null,
        maxAmount:
          form.type === "range" && form.maxAmount !== "" ? Number(form.maxAmount) : null,
        shortDesc: form.shortDesc,
        features,
        popupImage: popupImage ?? "",
        popupNote: form.popupNote,
        active: form.active,
        tiers:
          form.type === "range"
            ? tiers.map((t) => ({ label: t.label, days: Number(t.days), rate: Number(t.rate) }))
            : [],
      };
      if (isNew) {
        await api("/admin/packages", { method: "POST", body });
        showToast("New package published", "success");
      } else {
        await api(`/admin/packages/${id}`, { method: "PUT", body });
        showToast("Package updated", "success");
      }
      rerender();
      goBack();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save the package.", "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    try {
      await api(`/admin/packages/${existing.id}`, { method: "DELETE" });
      showToast("Package deleted", "success");
      rerender();
      goBack();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete the package.", "error");
    }
  };

  return (
    <div className="pb-10 animate-view">
      <TopAppBar title={isNew ? "Add New Package" : `Edit Package: ${existing?.name ?? "…"}`} />
      <form onSubmit={save} className="p-4 space-y-4">
        {/* Type */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Package Type</label>
            <div className="grid grid-cols-2 gap-2">
              {(["fixed", "range"] as const).map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => set({ type: tp })}
                  className={`py-2.5 rounded-xl border text-xs font-bold transition ${
                    form.type === tp
                      ? "bg-navy text-white border-navy"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {tp === "fixed" ? "Fixed Amount (Learners style)" : "Range Amount + Durations"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Package Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="e.g. Learners Fixed Deposit"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Badge Chip</label>
              <input
                type="text"
                value={form.badge}
                onChange={(e) => set({ badge: e.target.value })}
                placeholder="Fixed Lock"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">URL Key (slug)</label>
              <input
                type="text"
                value={form.slug}
                onChange={(e) => set({ slug: e.target.value })}
                placeholder="auto from name"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Hero Rate Line (e.g. 2.0% Daily)
            </label>
            <input
              type="text"
              value={form.payoutLabel}
              onChange={(e) => set({ payoutLabel: e.target.value })}
              placeholder={form.type === "fixed" ? "2.0% Daily" : "2.0% - 4.0% Daily"}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Hero Sub-line</label>
            <input
              type="text"
              value={form.payoutSub}
              onChange={(e) => set({ payoutSub: e.target.value })}
              placeholder="Automated profit credited every 24 hours"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        {/* Amounts */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3.5">
          <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">
            {form.type === "fixed" ? "Fixed Amount Configuration" : "Range Amount Configuration"}
          </h3>

          {form.type === "fixed" ? (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Fixed Lock Amount (BDT)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.fixedAmount}
                  onChange={(e) => set({ fixedAmount: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Daily Profit Rate (%)</label>
                <input
                  type="number"
                  step={0.1}
                  min={0.1}
                  required
                  value={form.dailyRate}
                  onChange={(e) => set({ dailyRate: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Minimum Amount (BDT)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.minAmount}
                    onChange={(e) => set({ minAmount: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Maximum (empty = ∞)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.maxAmount}
                    onChange={(e) => set({ maxAmount: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
                  />
                </div>
              </div>

              {/* Lock duration tiers */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-slate-700">Lock Durations &amp; Profit %</label>
                  <button
                    type="button"
                    onClick={() => setTiers((prev) => [...prev, { label: "", days: "30", rate: "3.0" }])}
                    className="px-2.5 py-1 rounded-lg bg-brand-light text-brand text-[11px] font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    Add Term
                  </button>
                </div>
                <div className="space-y-2">
                  {tiers.map((tier, idx) => (
                    <div key={idx} className="grid grid-cols-[1fr_70px_70px_32px] gap-2">
                      <input
                        type="text"
                        required
                        value={tier.label}
                        onChange={(e) =>
                          setTiers((prev) => prev.map((t, i) => (i === idx ? { ...t, label: e.target.value } : t)))
                        }
                        placeholder="Label (e.g. 30 Days)"
                        className="px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
                      />
                      <input
                        type="number"
                        min={1}
                        required
                        value={tier.days}
                        onChange={(e) =>
                          setTiers((prev) => prev.map((t, i) => (i === idx ? { ...t, days: e.target.value } : t)))
                        }
                        placeholder="Days"
                        className="px-2 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
                      />
                      <input
                        type="number"
                        step={0.1}
                        min={0.1}
                        required
                        value={tier.rate}
                        onChange={(e) =>
                          setTiers((prev) => prev.map((t, i) => (i === idx ? { ...t, rate: e.target.value } : t)))
                        }
                        placeholder="%"
                        className="px-2 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setTiers((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center justify-center"
                        aria-label="Remove term"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-slate-400 mt-1.5">
                  The highest profit % here is what the user sees first on the package page.
                </p>
              </div>
            </>
          )}
        </div>

        {/* Confirmation popup */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3.5">
          <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">Confirm &amp; Lock Popup</h3>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Popup Photo</label>
            {popupImage ? (
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={popupImage} className="w-full h-36 object-cover rounded-xl" alt="Popup photo" />
                <button
                  type="button"
                  onClick={clearPhoto}
                  className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-navy/80 text-white text-[10px] font-bold"
                >
                  Remove Photo
                </button>
              </div>
            ) : (
              <div className="w-full h-24 rounded-xl bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-[11px] font-semibold text-slate-400">
                No photo — a navy gradient with the package name is shown
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={(e) => onPhoto(e.target.files?.[0])}
              className="block w-full mt-2 text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-brand-light file:text-brand hover:file:bg-sky-100 cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Popup Note Line</label>
            <input
              type="text"
              value={form.popupNote}
              onChange={(e) => set({ popupNote: e.target.value })}
              placeholder="Shown under the details in the popup"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        {/* Description + terms */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Description</label>
            <textarea
              rows={3}
              value={form.shortDesc}
              onChange={(e) => set({ shortDesc: e.target.value })}
              placeholder="Shown under the terms on the package page"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-navy focus:bg-white focus:border-brand focus:outline-none"
            ></textarea>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Terms &amp; Conditions (one per line)
            </label>
            <textarea
              rows={4}
              value={form.featuresText}
              onChange={(e) => set({ featuresText: e.target.value })}
              placeholder={isNew ? "One rule per line…" : "Leave empty to keep the existing terms"}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-navy focus:bg-white focus:border-brand focus:outline-none"
            ></textarea>
            {!isNew && existing && existing.features.length > 0 ? (
              <p className="text-[10px] text-slate-400 mt-1">
                Current terms: {existing.features.length} line(s). Empty keeps them unchanged.
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">Visible to users</span>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => set({ active: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-12 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-6 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full py-3.5 rounded-xl bg-navy hover:bg-navy-light text-white text-sm font-bold shadow-lg shadow-navy/20 transition disabled:opacity-60"
        >
          {busy ? "Saving…" : isNew ? "Publish Package" : "Save Changes"}
        </button>

        {!isNew ? (
          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
            <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-2">Danger Zone</h3>
            {confirmDel ? (
              <div className="space-y-2">
                <input
                  type="text"
                  value={confirmDelText}
                  onChange={(e) => setConfirmDelText(e.target.value)}
                  placeholder='Type "DELETE" to confirm'
                  className="w-full px-3 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-navy focus:bg-white focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDel(false)}
                    className="py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={confirmDelText !== "DELETE"}
                    onClick={remove}
                    className="py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold disabled:opacity-50"
                  >
                    Delete Package
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDel(true)}
                className="w-full py-2.5 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold hover:bg-rose-100"
              >
                Delete this package
              </button>
            )}
          </div>
        ) : null}
      </form>
    </div>
  );
}
