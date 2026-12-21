"use client";

import { Plus, Pencil, Trash2 } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import { fmtBDT } from "@/lib/helpers";

/* --- PACKAGE MANAGEMENT — full CRUD over the same D1 database --- */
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
  popupNote: string;
  popupImage: string | null;
  active: boolean;
  tiers: { id: number; label: string; days: number; rate: number }[];
};

type PackagesResponse = { ok: true; items: Pkg[] };

export default function PackagesAdmin() {
  const { navigate, updateState, rerender, showToast } = useStore();
  const { data, loading, refresh } = useApi<PackagesResponse>("admin_packages", "/api/admin/packages");
  const items = data?.items ?? [];

  const activate = async (pkg: Pkg) => {
    try {
      const { api } = await import("@/lib/api");
      await api(`/admin/packages/${pkg.id}`, {
        method: "PUT",
        body: {
          ...pkg,
          features: [],
          active: !pkg.active,
        },
      });
      showToast(pkg.active ? "Package deactivated" : "Package activated", "success");
      rerender();
      void refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update the package.", "error");
    }
  };

  return (
    <div className="pb-10 animate-view">
      <TopAppBar
        title="Package Management"
        right={
          <button
            onClick={() => navigate("package-edit", { id: "new" })}
            className="px-3 py-1.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold flex items-center gap-1 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Package</span>
          </button>
        }
      />

      <div className="p-4 space-y-4">
        <div className="bg-white rounded-2xl p-3.5 border border-slate-100 text-xs text-slate-500">
          Every detail below is stored in the shared <span className="font-bold text-navy">safevault-db</span> database
          and shown live on the user Fixed Deposit pages.
        </div>

        {loading && items.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center text-xs font-semibold text-slate-400 border border-slate-100">
            Loading packages…
          </div>
        ) : (
          items.map((pkg) => (
            <div key={pkg.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-extrabold text-navy">{pkg.name}</h3>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                        pkg.type === "fixed"
                          ? "bg-indigo-50 text-indigo-600 border border-indigo-100"
                          : "bg-violet-50 text-violet-600 border border-violet-100"
                      }`}
                    >
                      {pkg.type}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                        pkg.active
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-500 border border-slate-200"
                      }`}
                    >
                      {pkg.active ? "Active" : "Hidden"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium mt-1">
                    /scheme-learners?p={pkg.slug}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => navigate("package-edit", { id: String(pkg.id) })}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-navy transition flex items-center gap-1"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    onClick={() => activate(pkg)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                      pkg.active
                        ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    }`}
                  >
                    {pkg.active ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 bg-slate-50 rounded-xl p-2.5 border border-slate-100 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Rate / Payout</span>
                  <span className="font-extrabold text-emerald-600">{pkg.payoutLabel}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">
                    {pkg.type === "fixed" ? "Fixed Amount" : "Lock Range"}
                  </span>
                  <span className="font-extrabold text-navy">
                    {pkg.type === "fixed"
                      ? fmtBDT(pkg.fixedAmount ?? 0)
                      : `${fmtBDT(pkg.minAmount ?? 0)} - ${
                          pkg.maxAmount != null && pkg.maxAmount > 0 ? fmtBDT(pkg.maxAmount) : "∞"
                        }`}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Popup Photo</span>
                  <span className="font-bold text-navy">{pkg.popupImage ? "Uploaded" : "Default gradient"}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Lock Durations</span>
                  <span className="font-bold text-navy">
                    {pkg.type === "range" ? `${pkg.tiers.length} terms` : "Open-ended (daily)"}
                  </span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
