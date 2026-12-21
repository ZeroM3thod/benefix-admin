"use client";

import { Layers, ArrowLeft } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { useStore } from "@/lib/store";

/* --- 5.3 PACKAGE MODULE PAGE --- */
export default function PackageModule() {
  const { goBack } = useStore();
  return (
    <div className="min-h-screen flex flex-col animate-view">
      <TopAppBar title="Package Management" />
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div className="w-20 h-20 rounded-3xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center mb-5 shadow-sm">
          <Layers className="w-10 h-10" />
        </div>
        <h2 className="text-lg font-extrabold text-navy mb-2">Package Management Module — Ready to Connect</h2>
        <p className="text-xs text-slate-500 max-w-xs leading-relaxed mb-6">
          This dedicated endpoint is prepared for linking your standalone FDR &amp; Investment Package configuration module.
        </p>
        <button
          onClick={goBack}
          className="px-6 py-3 rounded-xl bg-navy text-white text-xs font-bold shadow-md hover:bg-navy-light transition flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Dashboard</span>
        </button>
      </div>
    </div>
  );
}
