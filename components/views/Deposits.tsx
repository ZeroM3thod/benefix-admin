"use client";

import TopAppBar from "@/components/ui/TopAppBar";
import { StatusBadge, PaymentMethodBadge } from "@/components/ui/Badges";
import { useStore } from "@/lib/store";
import { fmtBDT, copyText, getUserById } from "@/lib/helpers";
import type { TabKey } from "@/lib/uiTypes";

/* --- 5.7 DEPOSIT MANAGEMENT --- */
export default function Deposits() {
  const { state, ui, setUi, updateState, rerender, showToast, navigate } = useStore();

  const counts = {
    Pending: state.deposits.filter((d) => d.status === "Pending").length,
    Approved: state.deposits.filter((d) => d.status === "Approved").length,
    Rejected: state.deposits.filter((d) => d.status === "Rejected").length,
  };
  const list = state.deposits.filter((d) => d.status === ui.depositTab);

  const handleDepositAction = (depId: string, newStatus: "Approved" | "Rejected") => {
    updateState((draft) => {
      const dep = draft.deposits.find((d) => d.id === depId);
      if (!dep || dep.status !== "Pending") return;
      dep.status = newStatus;
      if (newStatus === "Approved") {
        const user = draft.users.find((u) => u.id === dep.userId);
        if (user) {
          user.mainBalance = Number(user.mainBalance) + Number(dep.amount);
          user.totalDeposit = Number(user.totalDeposit) + Number(dep.amount);
        }
      }
    });
    showToast(
      `Deposit ${newStatus}${newStatus === "Approved" ? " & Wallet Credited" : ""}`,
      newStatus === "Approved" ? "success" : "info"
    );
    rerender();
  };

  return (
    <div className="pb-8 animate-view">
      <TopAppBar
        title="Deposit Requests"
        right={
          <span className="px-2.5 py-1 rounded-full bg-amber-400 text-navy text-[11px] font-extrabold">
            {counts.Pending} pending
          </span>
        }
      />

      <div className="p-4 space-y-4">
        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-100 shadow-xs">
          {(["Pending", "Approved", "Rejected"] as const).map((tab) => {
            const active = ui.depositTab === tab;
            return (
              <button
                key={tab}
                onClick={() => {
                  setUi({ depositTab: tab as TabKey });
                  rerender();
                }}
                className={`py-2 rounded-xl text-xs font-bold transition ${active ? "bg-navy text-white shadow-xs" : "text-slate-500 hover:bg-slate-50"}`}
              >
                {tab} ({counts[tab]})
              </button>
            );
          })}
        </div>

        {/* Cards */}
        <div className="space-y-3">
          {list.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-xs font-semibold text-slate-400 border border-slate-100">
              No {ui.depositTab.toLowerCase()} deposits.
            </div>
          ) : (
            list.map((dep) => {
              const user = getUserById(state, dep.userId) || { name: "Unknown User", phone: "-", id: dep.userId };
              return (
                <div key={dep.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <button
                        onClick={() => navigate("user-info", { userId: user.id })}
                        className="text-sm font-extrabold text-brand hover:underline text-left"
                      >
                        {user.name}
                      </button>
                      <p className="text-[11px] text-slate-500 font-medium">
                        {user.id} • {user.phone}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-extrabold text-navy">{fmtBDT(dep.amount)}</p>
                      <div className="mt-0.5">
                        <StatusBadge status={dep.status} />
                      </div>
                    </div>
                  </div>

                  {/* Light-tinted inner box */}
                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Method</span>
                      <PaymentMethodBadge method={dep.method} />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Sender Number</span>
                      <span className="font-bold text-navy">{dep.senderNumber}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Transaction ID</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-navy">{dep.trxId}</span>
                        <button
                          onClick={() => copyText(dep.trxId, "TrxID Copied", showToast)}
                          className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-brand hover:border-brand"
                        >
                          Copy
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Date / Time</span>
                      <span className="font-semibold text-slate-700">{dep.dateTime}</span>
                    </div>
                    <div className="pt-1 border-t border-slate-200/60">
                      <span className="text-[11px] text-slate-400 font-semibold block">Proof / Note:</span>
                      <span className="text-xs text-slate-700 font-medium">{dep.note || "No note provided"}</span>
                    </div>
                  </div>

                  {dep.status === "Pending" ? (
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        onClick={() => handleDepositAction(dep.id, "Rejected")}
                        className="py-2.5 rounded-xl border border-rose-500 text-rose-600 hover:bg-rose-50 text-xs font-bold transition"
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => handleDepositAction(dep.id, "Approved")}
                        className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs"
                      >
                        Approve
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
