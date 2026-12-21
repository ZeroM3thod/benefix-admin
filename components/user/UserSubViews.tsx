"use client";

import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtBDT, getLevel1DepositVolume, getReferralLevels, nowFormatted } from "@/lib/helpers";
import EventBanner from "@/components/ui/EventBanner";
import { StatusBadge } from "@/components/ui/Badges";
import { FDR_PACKAGES } from "@/lib/data";
import type { User, UserSubView } from "@/lib/types";

/* --- User App Sub-Views (Full Screen inside User App) --- */
export default function UserSubViews({
  user,
  subView,
  onClose,
}: {
  user: User;
  subView: UserSubView;
  onClose: () => void;
}) {
  return (
    <div>
      <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center gap-2.5">
        <button
          onClick={onClose}
          className="w-8 h-8 rounded-xl bg-slate-100 text-navy flex items-center justify-center"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h2 className="text-sm font-extrabold text-navy">{SUB_TITLES[subView]}</h2>
      </div>
      {subView === "deposit" ? <DepositSub user={user} /> : null}
      {subView === "withdraw" ? <WithdrawSub user={user} /> : null}
      {subView === "refer-team" ? <ReferTeamSub user={user} /> : null}
      {subView === "salary-rank" ? <SalaryRankSub user={user} /> : null}
      {subView === "support" ? <SupportSub user={user} /> : null}
      {subView === "events" ? <EventsSub user={user} /> : null}
    </div>
  );
}

const SUB_TITLES: Record<UserSubView, string> = {
  deposit: "Deposit Funds",
  withdraw: "Request Withdrawal",
  "refer-team": "3-Level Referral Team",
  "salary-rank": "Salary & Rank Progress",
  support: "Support Center",
  events: "Events & Circulars",
};

/* ---- Deposit ---- */
function DepositSub({ user }: { user: User }) {
  const { state, updateState, showToast, setUi, rerender } = useStore();
  const [method, setMethod] = useState("bKash");
  const [amount, setAmount] = useState("");
  const [sender, setSender] = useState(user.phone);
  const [trxId, setTrxId] = useState("");
  const [note, setNote] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (user.status === "Hold") {
      showToast("Account on Hold — Deposits are restricted", "error");
      return;
    }
    updateState((draft) => {
      draft.deposits.unshift({
        id: "DEP-" + Date.now(),
        userId: user.id,
        amount: Number(amount),
        method,
        senderNumber: sender.trim(),
        trxId: trxId.trim(),
        dateTime: nowFormatted(),
        note: note.trim() || "Submitted via User Portal",
        status: "Pending",
      });
    });
    showToast("Deposit request submitted for admin approval", "success");
    setUi({ userSubView: null });
    rerender();
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };

  return (
    <form onSubmit={submit} className="p-4 space-y-4">
      <div className="bg-white rounded-2xl p-4 border border-slate-100 space-y-3.5">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Payment Method</label>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy"
          >
            <option value="bKash">bKash Personal</option>
            <option value="Nagad">Nagad Personal</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Amount (BDT)</label>
          <input
            type="number"
            min={100}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 5000"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Sender Number</label>
          <input
            type="tel"
            required
            value={sender}
            onChange={(e) => setSender(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Transaction ID</label>
          <input
            type="text"
            required
            value={trxId}
            onChange={(e) => setTrxId(e.target.value)}
            placeholder="e.g. BK2612X9P2"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Note</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional reference note"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-navy"
          />
        </div>
      </div>
      <button type="submit" className="w-full py-3 rounded-xl bg-emerald-600 text-white text-xs font-bold">
        Submit Deposit Request
      </button>
    </form>
  );
}

/* ---- Withdraw ---- */
function WithdrawSub({ user }: { user: User }) {
  const { state, updateState, showToast, setUi, rerender } = useStore();
  const ws = state.withdrawSettings;
  const [method, setMethod] = useState("bKash");
  const [amount, setAmount] = useState("");
  const [account, setAccount] = useState(user.phone);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (user.status === "Hold") {
      showToast("Account on Hold — Withdrawals are restricted", "error");
      return;
    }
    if (!ws.manualWithdrawEnabled) {
      showToast("Withdrawals are currently paused by admin", "error");
      return;
    }
    const amt = Number(amount);
    if (amt < ws.minLimit) {
      showToast(`Minimum withdrawal is ${fmtBDT(ws.minLimit)}`, "error");
      return;
    }
    if (amt > Number(user.mainBalance)) {
      showToast("Insufficient Main Balance", "error");
      return;
    }
    const fee = Math.round((amt * ws.feePercent) / 100);
    const net = amt - fee;
    updateState((draft) => {
      const u = draft.users.find((x) => x.id === user.id);
      if (u) u.mainBalance -= amt;
      draft.withdrawals.unshift({
        id: "WDR-" + Date.now(),
        userId: user.id,
        requestedAmount: amt,
        feeDeducted: fee,
        netPayable: net,
        method,
        accountNumber: account.trim(),
        dateTime: nowFormatted(),
        status: "Pending",
      });
    });
    showToast("Withdrawal request submitted", "success");
    setUi({ userSubView: null });
    rerender();
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };

  return (
    <div className="p-4 space-y-4">
      <div className="bg-sky-50 border border-sky-100 rounded-2xl p-3.5 text-xs space-y-1">
        <p className="font-extrabold text-navy">Withdraw Rules</p>
        <p className="text-slate-600">
          Min Limit: <span className="font-bold">{fmtBDT(ws.minLimit)}</span> • Fee: <span className="font-bold">{ws.feePercent}%</span>
        </p>
        <p className="text-slate-600">
          Window: <span className="font-bold">{ws.startTime} - {ws.endTime}</span> ({ws.activeDays.join(", ")})
        </p>
        <p className={`font-bold ${ws.manualWithdrawEnabled ? "text-emerald-600" : "text-rose-600"}`}>
          Status: {ws.manualWithdrawEnabled ? "Withdrawals Open" : "Currently Paused by Admin"}
        </p>
      </div>

      <form onSubmit={submit} className="bg-white rounded-2xl p-4 border border-slate-100 space-y-3.5">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Payout Method</label>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy"
          >
            <option value="bKash">bKash</option>
            <option value="Nagad">Nagad</option>
            <option value="Bank Card">Bank Card</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Amount (Available: {fmtBDT(user.mainBalance)})
          </label>
          <input
            type="number"
            min={ws.minLimit}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={`Min ${ws.minLimit}`}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Account / Wallet Number</label>
          <input
            type="text"
            required
            value={account}
            onChange={(e) => setAccount(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-navy"
          />
        </div>
        <button type="submit" className="w-full py-3 rounded-xl bg-navy text-white text-xs font-bold">
          Submit Withdraw Request
        </button>
      </form>
    </div>
  );
}

/* ---- Refer Team ---- */
function ReferTeamSub({ user }: { user: User }) {
  const { state } = useStore();
  const refs = getReferralLevels(state, user.id);
  const rc = state.referCommission;

  const groups = [
    { title: "Level 1 (Direct)", list: refs.level1 },
    { title: "Level 2", list: refs.level2 },
    { title: "Level 3", list: refs.level3 },
  ];

  return (
    <div className="p-4 space-y-3">
      <div className="bg-white rounded-2xl p-4 border border-slate-100">
        <p className="text-xs font-bold text-slate-500">Total Network Size</p>
        <p className="text-xl font-extrabold text-navy">{refs.total} Members</p>
        <p className="text-[11px] text-brand font-semibold mt-1">
          Rates: L1 {rc.level1}% • L2 {rc.level2}% • L3 {rc.level3}%
        </p>
      </div>
      {groups.map((grp) => (
        <div key={grp.title} className="bg-white rounded-2xl p-4 border border-slate-100 space-y-2">
          <div className="flex justify-between items-center">
            <h4 className="text-xs font-extrabold text-navy">{grp.title}</h4>
            <span className="text-xs font-bold text-brand">{grp.list.length}</span>
          </div>
          {grp.list.length === 0 ? (
            <p className="text-[11px] text-slate-400">No members yet</p>
          ) : (
            grp.list.map((m) => (
              <div key={m.id} className="flex items-center justify-between py-1.5 border-t border-slate-50 text-xs">
                <span className="font-bold text-navy">{m.name}</span>
                <span className="text-slate-500">
                  {m.phone} • {fmtBDT(m.totalDeposit)}
                </span>
              </div>
            ))
          )}
        </div>
      ))}
    </div>
  );
}

/* ---- Salary & Rank Progress ---- */
function SalaryRankSub({ user }: { user: User }) {
  const { state, updateState, showToast } = useStore();
  const l1Vol = getLevel1DepositVolume(state, user.id);

  const applyRank = (rankId: string, type: "cash" | "monthly") => {
    const rank = state.ranks.find((r) => r.id === rankId);
    if (!rank) return;
    updateState((draft) => {
      const targetArr = type === "cash" ? draft.cashRewardApps : draft.monthlySalaryApps;
      targetArr.unshift({
        id: (type === "cash" ? "CRA-" : "MSA-") + Date.now(),
        userId: user.id,
        rankName: rank.name,
        amount: type === "cash" ? rank.cashReward : rank.monthlySalary,
        fullName: user.name,
        mobile: user.phone,
        receiveVia: "bKash",
        accountNumber: user.phone,
        note: `Submitted from User App for ${rank.name} rank`,
        status: "Pending",
      });
    });
    showToast(`${type === "cash" ? "Cash Reward" : "Monthly Salary"} claim submitted`, "success");
  };

  return (
    <div className="p-4 space-y-3">
      <div className="bg-navy text-white rounded-2xl p-4">
        <p className="text-[11px] text-sky-200">Your Level-1 Team Deposit Volume</p>
        <p className="text-xl font-extrabold mt-0.5">{fmtBDT(l1Vol)}</p>
      </div>
      {state.ranks.map((r) => {
        const pct = Math.min(100, Math.round((l1Vol / Math.max(1, r.targetDeposit)) * 100));
        const eligible = l1Vol >= r.targetDeposit;
        return (
          <div key={r.id} className="bg-white rounded-2xl p-4 border border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-navy">{r.name}</h4>
              <span className={`text-xs font-bold ${eligible ? "text-emerald-600" : "text-brand"}`}>{pct}%</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className={`h-full ${eligible ? "bg-emerald-500" : "bg-brand"}`} style={{ width: `${pct}%` }}></div>
            </div>
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>
                Target: <strong className="text-navy">{fmtBDT(r.targetDeposit)}</strong>
              </span>
              <span>
                Reward: <strong className="text-emerald-600">{fmtBDT(r.cashReward)}</strong> • Salary:{" "}
                <strong className="text-brand">{fmtBDT(r.monthlySalary)}</strong>
              </span>
            </div>
            {eligible ? (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() => applyRank(r.id, "cash")}
                  className="py-2 rounded-xl bg-emerald-600 text-white text-[11px] font-bold"
                >
                  Claim Cash Reward
                </button>
                <button
                  onClick={() => applyRank(r.id, "monthly")}
                  className="py-2 rounded-xl bg-navy text-white text-[11px] font-bold"
                >
                  Claim Monthly Salary
                </button>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/* ---- Support ---- */
function SupportSub({ user }: { user: User }) {
  const { state } = useStore();
  const sc = state.supportConfig;
  void FDR_PACKAGES; /* parity note: packages unused here, same as original */

  return (
    <div className="p-4 space-y-3">
      <div className="bg-gradient-to-r from-navy to-brand text-white rounded-2xl p-4 flex items-center justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-wider text-sky-200 font-bold">Official Channel</p>
          <h3 className="text-sm font-extrabold mt-0.5">{sc.officialTitle}</h3>
        </div>
        <a
          href={sc.officialUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-3.5 py-2 rounded-xl bg-white text-navy text-xs font-extrabold"
        >
          {sc.officialBtnText}
        </a>
      </div>
      {sc.teams.map((t) => (
        <div key={t.id} className="bg-white rounded-2xl p-4 border border-slate-100 flex items-center justify-between">
          <div>
            <h4 className="text-xs font-extrabold text-navy">{t.name}</h4>
            <p className="text-[11px] text-slate-500">
              {t.role} • {t.hours}
            </p>
          </div>
          <a
            href={t.contact}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl bg-brand-light text-brand text-xs font-bold"
          >
            Contact
          </a>
        </div>
      ))}
    </div>
  );
}

/* ---- Events & Circulars ---- */
function EventsSub({ user }: { user: User }) {
  const { state } = useStore();
  void user;
  return (
    <div className="p-4 space-y-3">
      {state.events.map((ev) => (
        <div key={ev.id} className="bg-white rounded-2xl p-4 border border-slate-100 space-y-2.5">
          <EventBanner ev={ev} />
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-brand">{ev.circularCode}</span>
            <StatusBadge status={ev.status} />
          </div>
          <h4 className="text-sm font-extrabold text-navy">{ev.title}</h4>
          <p className="text-xs text-slate-500">{ev.description}</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-sky-50 rounded-xl p-2.5">
              <span className="text-[10px] text-slate-500 block">{ev.box1Label}</span>
              <span className="text-xs font-extrabold text-navy">{ev.box1Value}</span>
            </div>
            <div className="bg-emerald-50 rounded-xl p-2.5">
              <span className="text-[10px] text-slate-500 block">{ev.box2Label}</span>
              <span className="text-xs font-extrabold text-emerald-700">{ev.box2Value}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
