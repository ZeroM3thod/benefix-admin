"use client";

import { Settings } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { StatusBadge, PaymentMethodBadge } from "@/components/ui/Badges";
import { useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import { api } from "@/lib/api";
import { fmtBDT, copyText } from "@/lib/helpers";
import type { TabKey } from "@/lib/uiTypes";

/* --- 5.8 WITHDRAW MANAGEMENT — real payout requests from the database --- */
type Wdr = {
  id: string;
  userId: number;
  method: string;
  accountNumber: string;
  requestedAmount: number;
  feeDeducted: number;
  netPayable: number;
  status: string;
  createdAt: string;
  userName?: string;
  userPhone?: string;
};

type WdrResponse = { ok: true; items: Wdr[] };

function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return (
    d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) +
    ", " +
    d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
  );
}

export default function Withdrawals() {
  const { ui, setUi, rerender, showToast, navigate } = useStore();
  const { data, loading, refresh } = useApi<WdrResponse>("admin_withdrawals", "/api/admin/withdrawals");

  const all = data?.items ?? [];
  const counts = {
    Pending: all.filter((w) => w.status === "Pending").length,
    Approved: all.filter((w) => w.status === "Approved").length,
    Rejected: all.filter((w) => w.status === "Rejected").length,
  };
  const list = all.filter((w) => w.status === ui.withdrawTab);

  const handleWithdrawAction = async (wId: string, newStatus: "Approved" | "Rejected") => {
    try {
      await api(`/admin/withdrawals/${wId}`, {
        method: "POST",
        body: { action: newStatus === "Approved" ? "approve" : "reject", note: "" },
      });
      showToast(
        newStatus === "Rejected" ? "Withdrawal rejected & refunded to wallet" : "Withdrawal marked Approved",
        newStatus === "Approved" ? "success" : "info"
      );
      rerender();
      void refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not process the request.", "error");
    }
  };

  return (
    <div className="pb-8 animate-view">
      <TopAppBar
        title="Withdraw Requests"
        right={
          <button
            onClick={() => navigate("withdraw-settings")}
            className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Settings</span>
          </button>
        }
      />

      <div className="p-4 space-y-4">
        <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-100 shadow-xs">
          {(["Pending", "Approved", "Rejected"] as const).map((tab) => {
            const active = ui.withdrawTab === tab;
            return (
              <button
                key={tab}
                onClick={() => {
                  setUi({ withdrawTab: tab as TabKey });
                  rerender();
                }}
                className={`py-2 rounded-xl text-xs font-bold transition ${active ? "bg-navy text-white shadow-xs" : "text-slate-500 hover:bg-slate-50"}`}
              >
                {tab} ({counts[tab]})
              </button>
            );
          })}
        </div>

        <div className="space-y-3">
          {loading && all.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-xs font-semibold text-slate-400 border border-slate-100">
              Loading requests…
            </div>
          ) : list.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-xs font-semibold text-slate-400 border border-slate-100">
              No {ui.withdrawTab.toLowerCase()} withdrawals.
            </div>
          ) : (
            list.map((w) => (
              <div key={w.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <button
                      onClick={() => navigate("user-info", { userId: String(w.userId) })}
                      className="text-sm font-extrabold text-brand hover:underline text-left"
                    >
                      {w.userName || "Member"}
                    </button>
                    <p className="text-[11px] text-slate-500 font-medium">
                      {w.userPhone} • {fmtDateTime(w.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={w.status} />
                </div>

                <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Requested Amount</span>
                    <span className="font-bold text-navy">{fmtBDT(w.requestedAmount)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Fee Deducted</span>
                    <span className="font-semibold text-rose-600">-{fmtBDT(w.feeDeducted)}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200/70">
                    <span className="text-slate-700 font-bold">Net Payable</span>
                    <span className="text-sm font-extrabold text-emerald-700">{fmtBDT(w.netPayable)}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-slate-500 font-medium">Payout Method</span>
                    <PaymentMethodBadge method={w.method} />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Account / Wallet</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-navy">{w.accountNumber}</span>
                      <button
                        onClick={() => copyText(w.accountNumber, "Account Copied", showToast)}
                        className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-brand"
                      >
                        Copy
                      </button>
                    </div>
                  </div>
                </div>

                {w.status === "Pending" ? (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      onClick={() => handleWithdrawAction(w.id, "Rejected")}
                      className="py-2.5 rounded-xl border border-rose-500 text-rose-600 hover:bg-rose-50 text-xs font-bold transition"
                    >
                      Reject &amp; Refund
                    </button>
                    <button
                      onClick={() => handleWithdrawAction(w.id, "Approved")}
                      className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                    >
                      Approve
                    </button>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
