"use client";

import TopAppBar from "@/components/ui/TopAppBar";
import { StatusBadge, PaymentMethodBadge } from "@/components/ui/Badges";
import { useStore } from "@/lib/store";
import { fmtBDT, copyText, getUserById } from "@/lib/helpers";
import type { TabKey } from "@/lib/uiTypes";

/* --- 5.10c SALARY/CASH APPLICATIONS LIST --- */
export default function SalaryApps({ type }: { type: "cash" | "monthly" }) {
  const { state, ui, setUi, updateState, rerender, showToast, navigate } = useStore();

  const isCash = type === "cash";
  const title = isCash ? "Cash Reward Applications" : "Monthly Salary Applications";
  const apps = isCash ? state.cashRewardApps : state.monthlySalaryApps;
  const activeTab = isCash ? ui.cashRewardTab : ui.salaryAppTab;

  const counts = {
    Pending: apps.filter((a) => a.status === "Pending").length,
    Approved: apps.filter((a) => a.status === "Approved").length,
    Rejected: apps.filter((a) => a.status === "Rejected").length,
  };
  const filtered = apps.filter((a) => a.status === activeTab);

  const handleSalaryAppAction = (appId: string, newStatus: "Approved" | "Rejected") => {
    updateState((draft) => {
      const list = isCash ? draft.cashRewardApps : draft.monthlySalaryApps;
      const app = list.find((a) => a.id === appId);
      if (!app || app.status !== "Pending") return;
      app.status = newStatus;
      if (newStatus === "Approved") {
        const user = draft.users.find((u) => u.id === app.userId);
        if (user) {
          user.mainBalance = Number(user.mainBalance) + Number(app.amount);
        }
      }
    });
    showToast(
      `Application ${newStatus}${newStatus === "Approved" ? " & Credited" : ""}`,
      newStatus === "Approved" ? "success" : "info"
    );
    rerender();
  };

  return (
    <div className="pb-8 animate-view">
      <TopAppBar
        title={title}
        right={
          <span className="px-2.5 py-1 rounded-full bg-amber-400 text-navy text-[11px] font-extrabold">
            {counts.Pending} pending
          </span>
        }
      />

      <div className="p-4 space-y-4">
        <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-100 shadow-xs">
          {(["Pending", "Approved", "Rejected"] as const).map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => {
                  setUi(isCash ? { cashRewardTab: tab as TabKey } : { salaryAppTab: tab as TabKey });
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
          {filtered.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-xs font-semibold text-slate-400 border border-slate-100">
              No {activeTab.toLowerCase()} applications.
            </div>
          ) : (
            filtered.map((app) => {
              const user = getUserById(state, app.userId) || { name: app.fullName, id: app.userId };
              return (
                <div key={app.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <button
                        onClick={() => navigate("user-info", { userId: user.id })}
                        className="text-sm font-extrabold text-brand hover:underline text-left"
                      >
                        {user.name}
                      </button>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-extrabold">
                          {app.rankName}
                        </span>
                        <span className="text-[11px] text-slate-400 font-medium">{user.id}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-extrabold text-navy">{fmtBDT(app.amount)}</p>
                      <div className="mt-0.5">
                        <StatusBadge status={app.status} />
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Full Name</span>
                      <span className="font-bold text-navy">{app.fullName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Mobile Number</span>
                      <span className="font-bold text-navy">{app.mobile}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Receive Via</span>
                      <PaymentMethodBadge method={app.receiveVia} />
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Account Number</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-navy">{app.accountNumber}</span>
                        <button
                          onClick={() => copyText(app.accountNumber, "Account Copied", showToast)}
                          className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-brand"
                        >
                          Copy
                        </button>
                      </div>
                    </div>
                    <div className="pt-1 border-t border-slate-200/60">
                      <span className="text-[11px] text-slate-400 font-semibold block">Note:</span>
                      <span className="text-slate-700 font-medium">{app.note || "-"}</span>
                    </div>
                  </div>

                  {app.status === "Pending" ? (
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        onClick={() => handleSalaryAppAction(app.id, "Rejected")}
                        className="py-2.5 rounded-xl border border-rose-500 text-rose-600 hover:bg-rose-50 text-xs font-bold transition"
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => handleSalaryAppAction(app.id, "Approved")}
                        className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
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
