/* Status pill badges (statusBadgeHTML in the original). */
export function StatusBadge({ status }: { status: string }) {
  if (status === "Active" || status === "Approved" || status === "Ongoing" || status === "Locked") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
        {status}
      </span>
    );
  }
  if (status === "Hold" || status === "Pending") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
        {status}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
      <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
      {status}
    </span>
  );
}

/* Payment method chip (paymentMethodBadge in the original). */
export function PaymentMethodBadge({ method }: { method: string }) {
  if (method === "bKash") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-pink-50 text-pink-600 border border-pink-200">
        bKash
      </span>
    );
  }
  if (method === "Nagad") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-orange-50 text-orange-600 border border-orange-200">
        Nagad
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-sky-50 text-sky-700 border border-sky-200">
      {method}
    </span>
  );
}
