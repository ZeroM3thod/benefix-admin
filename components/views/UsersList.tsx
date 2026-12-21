"use client";

import { Search, X, UserX } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { StatusBadge } from "@/components/ui/Badges";
import { useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import { fmtBDT } from "@/lib/helpers";

/* --- 5.4 USER LIST PAGE — real members from the shared database --- */
type AdminUser = {
  id: number;
  accountId: string;
  name: string;
  phone: string;
  status: string;
  mainBalance: number;
  fdBalance: number;
  refBalance: number;
  totalDeposit: number;
  totalWithdraw: number;
  directRefs: number;
};

type UsersResponse = { ok: true; items: AdminUser[] };

export default function UsersList() {
  const { ui, setUi, rerender, navigate } = useStore();
  const users = useApi<UsersResponse>("admin_users", "/api/admin/users");

  const q = ui.userSearch.trim().toLowerCase();
  const all = users.data?.items ?? [];
  const filtered = all.filter(
    (u) =>
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.accountId.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q)
  );

  return (
    <div className="pb-8 animate-view">
      <TopAppBar
        title="User Management"
        right={
          <span className="px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold">{all.length} users</span>
        }
      />

      <div className="p-4 space-y-4">
        {/* Real-Time Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={ui.userSearch}
            onChange={(e) => setUi({ userSearch: e.target.value })}
            placeholder="Search by Name, Account ID, or Phone..."
            className="w-full pl-10 pr-10 py-3 rounded-2xl bg-white border border-slate-200 text-xs font-semibold text-navy placeholder:text-slate-400 focus:border-brand focus:outline-none shadow-xs"
          />
          {ui.userSearch ? (
            <button
              onClick={() => {
                setUi({ userSearch: "" });
                rerender();
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
        </div>

        <div className="space-y-3">
          {users.loading && all.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-slate-100 text-xs font-semibold text-slate-400">
              Loading members…
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-slate-100">
              <UserX className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-500">No members matched &quot;{ui.userSearch}&quot;</p>
            </div>
          ) : (
            filtered.map((u) => {
              const totalBalance = u.mainBalance + u.fdBalance + u.refBalance;
              return (
                <div key={u.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-extrabold text-navy">{u.name}</h3>
                        <StatusBadge status={u.status} />
                      </div>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">
                        {u.phone} • <span className="text-brand font-bold">{u.accountId}</span>
                      </p>
                    </div>
                    <button
                      onClick={() => navigate("user-info", { userId: String(u.id) })}
                      className="px-3 py-1.5 rounded-xl bg-navy text-white text-[11px] font-bold hover:bg-navy-light active:scale-95 transition shrink-0"
                    >
                      View Info
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <div>
                      <p className="text-[10px] font-semibold text-slate-400">Total Balance</p>
                      <p className="text-xs font-extrabold text-navy mt-0.5">{fmtBDT(totalBalance)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold text-slate-400">Total Deposit</p>
                      <p className="text-xs font-extrabold text-emerald-600 mt-0.5">{fmtBDT(u.totalDeposit)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold text-slate-400">Total Refer</p>
                      <p className="text-xs font-extrabold text-brand mt-0.5">{u.directRefs} Direct</p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
