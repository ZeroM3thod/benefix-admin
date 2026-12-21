"use client";

import { GitBranch, Award, Headphones, Megaphone, ChevronRight } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtBDT, getLevel1DepositVolume, getReferralLevels, copyText, initialsOf } from "@/lib/helpers";
import { StatusBadge } from "@/components/ui/Badges";
import type { User } from "@/lib/types";

/* --- User Tab: Profile --- */
export default function UserTabProfile({
  user,
  onSubView,
}: {
  user: User;
  onSubView: (subView: string) => void;
}) {
  const { state, showToast } = useStore();
  const refs = getReferralLevels(state, user.id);
  const l1Vol = getLevel1DepositVolume(state, user.id);

  return (
    <div className="p-4 space-y-4">
      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-navy text-white font-extrabold flex items-center justify-center">
            {initialsOf(user.name)}
          </div>
          <div>
            <h2 className="text-base font-extrabold text-navy">{user.name}</h2>
            <p className="text-xs text-slate-500">
              {user.phone} • {user.id}
            </p>
          </div>
        </div>
        <StatusBadge status={user.status} />
      </div>

      {/* Invite / Refer Code Card */}
      <div className="bg-gradient-to-r from-brand to-sky-600 text-white rounded-2xl p-4 flex items-center justify-between shadow-sm">
        <div>
          <p className="text-[11px] text-sky-100 font-semibold">My Referral Code</p>
          <p className="text-lg font-extrabold tracking-wider">{user.referCode}</p>
        </div>
        <button
          onClick={() => copyText(user.referCode, "Refer Code Copied", showToast)}
          className="px-3.5 py-2 rounded-xl bg-white text-brand text-xs font-extrabold"
        >
          Copy Code
        </button>
      </div>

      {/* Menu List */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs divide-y divide-slate-100">
        <button
          onClick={() => onSubView("refer-team")}
          className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-50"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
              <GitBranch className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-navy">My Referral Team</p>
              <p className="text-[11px] text-slate-400">
                {refs.total} members • L1 Vol: {fmtBDT(l1Vol)}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onSubView("salary-rank")}
          className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-50"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-navy">Salary &amp; Rank Progress</p>
              <p className="text-[11px] text-slate-400">Track milestones &amp; claim rewards</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onSubView("support")}
          className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-50"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
              <Headphones className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-navy">Support Center</p>
              <p className="text-[11px] text-slate-400">Official channel &amp; live managers</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onSubView("events")}
          className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-50"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-brand flex items-center justify-center">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-navy">Events &amp; Circulars</p>
              <p className="text-[11px] text-slate-400">Promotions &amp; announcements</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      </div>
    </div>
  );
}
