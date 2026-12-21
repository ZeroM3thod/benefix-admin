"use client";

import { ChevronLeft } from "lucide-react";
import { useStore } from "@/lib/store";

/* Sticky navy top app bar with back button (same as topAppBar() in the original). */
export default function TopAppBar({
  title,
  right,
}: {
  title: string;
  right?: React.ReactNode;
}) {
  const { goBack } = useStore();
  return (
    <header className="sticky top-0 z-30 bg-navy text-white px-4 py-3.5 flex items-center justify-between shadow-sm">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          onClick={goBack}
          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 transition flex items-center justify-center shrink-0"
          aria-label="Back"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-[15px] font-bold tracking-tight truncate">{title}</h1>
      </div>
      <div className="shrink-0 flex items-center gap-2">{right}</div>
    </header>
  );
}
