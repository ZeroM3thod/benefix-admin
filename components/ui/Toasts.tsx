"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";

/* Toast notification container (#toast-container + showToast in the original):
   2600ms visible -> 200ms fade -> removed. */
export default function Toasts() {
  const { toasts, removeToast } = useStore();
  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-[92%] max-w-[420px] pointer-events-none flex flex-col gap-2">
      {toasts.map((t) => (
        <ToastItem key={t.id} id={t.id} message={t.message} type={t.type} onRemove={removeToast} />
      ))}
    </div>
  );
}

function ToastItem({
  id,
  message,
  type,
  onRemove,
}: {
  id: number;
  message: string;
  type: string;
  onRemove: (id: number) => void;
}) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const t1 = setTimeout(() => setFading(true), 2600);
    const t2 = setTimeout(() => onRemove(id), 2820);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [id, onRemove]);

  const colors =
    type === "success"
      ? "bg-emerald-600 text-white shadow-emerald-900/20"
      : type === "error"
        ? "bg-rose-600 text-white shadow-rose-900/20"
        : "bg-navy text-white shadow-navy/25";

  return (
    <div
      className={`${colors} px-4 py-3 rounded-xl shadow-lg text-xs font-semibold flex items-center justify-between gap-2 pointer-events-auto animate-view`}
      style={fading ? { opacity: 0, transition: "opacity 0.2s ease" } : undefined}
    >
      <span>{message}</span>
    </div>
  );
}
