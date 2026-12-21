"use client";

import { ArrowDownLeft, ArrowUpRight, Users, Award, Headphones, Megaphone } from "lucide-react";
import EventBanner from "@/components/ui/EventBanner";
import { useStore } from "@/lib/store";
import { fmtBDT } from "@/lib/helpers";
import type { User } from "@/lib/types";

/* --- User Tab: Home --- */
export default function UserTabHome({
  user,
  onSubView,
}: {
  user: User;
  onSubView: (subView: string) => void;
}) {
  const { state } = useStore();
  const totalPortfolio = Number(user.mainBalance) + Number(user.fdrBalance) + Number(user.referBalance);
  const ongoingEvents = state.events.filter((e) => e.status === "Ongoing");

  const quickActions = [
    { label: "Deposit", icon: ArrowDownLeft, cls: "bg-emerald-50 text-emerald-600", sub: "deposit" },
    { label: "Withdraw", icon: ArrowUpRight, cls: "bg-amber-50 text-amber-600", sub: "withdraw" },
    { label: "Team", icon: Users, cls: "bg-sky-50 text-brand", sub: "refer-team" },
    { label: "Salary Rank", icon: Award, cls: "bg-violet-50 text-violet-600", sub: "salary-rank" },
  ];

  return (
    <div>
      {/* User Header */}
      <div className="bg-navy text-white px-5 pt-5 pb-12 rounded-b-3xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-[11px] text-sky-200 font-medium">Assalamu Alaikum,</p>
            <h2 className="text-lg font-extrabold tracking-tight">{user.name}</h2>
          </div>
          <div className="text-right">
            <span className="px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold">{user.id}</span>
          </div>
        </div>

        <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-2xl p-4">
          <p className="text-[11px] text-slate-300 font-semibold">Total Portfolio Balance</p>
          <p className="text-2xl font-extrabold mt-0.5">{fmtBDT(totalPortfolio)}</p>
          <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-white/15 text-[11px]">
            <div>
              <span className="text-slate-300 block">Main</span>
              <span className="font-bold">{fmtBDT(user.mainBalance)}</span>
            </div>
            <div>
              <span className="text-slate-300 block">FDR Locked</span>
              <span className="font-bold">{fmtBDT(user.fdrBalance)}</span>
            </div>
            <div>
              <span className="text-slate-300 block">Refer</span>
              <span className="font-bold">{fmtBDT(user.referBalance)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Action Grid */}
      <div className="px-4 -mt-5">
        <div className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-sm grid grid-cols-4 gap-2">
          {quickActions.map((a) => (
            <button
              key={a.label}
              onClick={() => onSubView(a.sub)}
              className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-slate-50 transition"
            >
              <div className={`w-10 h-10 rounded-xl ${a.cls} flex items-center justify-center`}>
                <a.icon className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-bold text-navy">{a.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Official Support & Events Quick Links */}
      <div className="px-4 mt-4 grid grid-cols-2 gap-3">
        <button
          onClick={() => onSubView("support")}
          className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-xs flex items-center gap-2.5 text-left"
        >
          <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
            <Headphones className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-navy">Help Desk</p>
            <p className="text-[10px] text-slate-400">24/7 Support</p>
          </div>
        </button>

        <button
          onClick={() => onSubView("events")}
          className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-xs flex items-center gap-2.5 text-left"
        >
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-brand flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-navy">Circulars</p>
            <p className="text-[10px] text-slate-400">{ongoingEvents.length} Ongoing</p>
          </div>
        </button>
      </div>

      {/* Active Events Preview */}
      <div className="px-4 mt-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">Latest Announcements</h3>
          <button onClick={() => onSubView("events")} className="text-xs font-bold text-brand">
            View All
          </button>
        </div>
        {ongoingEvents.length === 0 ? (
          <div className="bg-white rounded-2xl p-6 text-center text-xs text-slate-400">No active campaigns right now.</div>
        ) : (
          ongoingEvents.slice(0, 2).map((ev) => (
            <div key={ev.id} className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-xs space-y-2.5">
              <EventBanner ev={ev} />
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-slate-50 rounded-xl p-2">
                  <span className="text-[10px] text-slate-400 font-semibold block">{ev.box1Label}</span>
                  <span className="text-xs font-extrabold text-navy">{ev.box1Value}</span>
                </div>
                <div className="bg-slate-50 rounded-xl p-2">
                  <span className="text-[10px] text-slate-400 font-semibold block">{ev.box2Label}</span>
                  <span className="text-xs font-extrabold text-emerald-600">{ev.box2Value}</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
