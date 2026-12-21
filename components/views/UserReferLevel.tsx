"use client";

import { ChevronRight } from "lucide-react";
import TopAppBar from "@/components/ui/TopAppBar";
import { StatusBadge } from "@/components/ui/Badges";
import { useStore } from "@/lib/store";
import { fmtBDT, getReferralLevels, getUserById } from "@/lib/helpers";

/* --- 5.6 LEVEL MEMBERS SUB-PAGE --- */
export default function UserReferLevel({ userId, level }: { userId: string; level: number }) {
  const { state, navigate } = useStore();
  const user = getUserById(state, userId);
  if (!user) {
    return (
      <div className="animate-view">
        <TopAppBar title="Referral Level" />
      </div>
    );
  }
  const refs = getReferralLevels(state, user.id);
  const list = level === 1 ? refs.level1 : level === 2 ? refs.level2 : refs.level3;

  return (
    <div className="pb-8 animate-view">
      <TopAppBar
        title={`Level ${level} Members`}
        right={<span className="px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold">{list.length}</span>}
      />
      <div className="p-4 space-y-3">
        <div className="bg-white rounded-2xl p-3.5 border border-slate-100 text-xs text-slate-500">
          Showing <span className="font-bold text-navy">Level {level}</span> downline under{" "}
          <span className="font-bold text-brand">{user.name}</span>
        </div>
        {list.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center text-xs font-semibold text-slate-400 border border-slate-100">
            No members in Level {level} yet.
          </div>
        ) : (
          list.map((m) => (
            <div key={m.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs flex items-center justify-between">
              <div>
                <button
                  onClick={() => navigate("user-info", { userId: m.id })}
                  className="text-sm font-extrabold text-brand hover:underline text-left"
                >
                  {m.name}
                </button>
                <p className="text-xs text-slate-500 mt-0.5">
                  {m.phone} • {m.id}
                </p>
                <p className="text-[11px] text-emerald-600 font-bold mt-1">Deposit: {fmtBDT(m.totalDeposit)}</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <StatusBadge status={m.status} />
                <button
                  onClick={() => navigate("user-info", { userId: m.id })}
                  className="text-[11px] font-bold text-navy flex items-center gap-0.5"
                >
                  Info <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
