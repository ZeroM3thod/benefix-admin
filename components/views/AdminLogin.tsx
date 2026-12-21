"use client";

import { useState } from "react";
import { ShieldCheck, Mail, Lock, ArrowRight } from "lucide-react";
import { useStore } from "@/lib/store";
import { createInitialState } from "@/lib/data";

/* --- 5.1 ADMIN LOGIN --- */
const ADMIN_EMAIL = "administrator@login.com";
const ADMIN_PASSWORD = "SRSBSJ#2026";

export default function AdminLogin() {
  const { updateState, resetTo, showToast } = useStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (email.trim() === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
      updateState((draft) => {
        draft.isAdminLoggedIn = true;
      });
      resetTo("admin-dashboard");
      showToast("Welcome back, BENEFIX Admin", "success");
    } else {
      setError("Invalid administrator email or password.");
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center px-5 py-10 bg-gradient-to-b from-navy via-navy to-navy-dark animate-view">
      <div className="mb-7 text-center">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-brand/20 border border-brand/40 flex items-center justify-center mb-3 shadow-lg shadow-brand/20">
          <ShieldCheck className="w-8 h-8 text-brand" />
        </div>
        <h1 className="text-2xl font-extrabold text-white tracking-tight">
          BENE<span className="text-brand">FIX</span>
        </h1>
        <p className="text-xs text-slate-300 mt-1 font-medium">Executive Fintech Control &amp; Operations</p>
      </div>

      <div className="bg-white rounded-2xl p-6 shadow-2xl border border-slate-100">
        <h2 className="text-lg font-bold text-navy mb-1">Admin Sign In</h2>
        <p className="text-xs text-slate-500 mb-5">Enter authorized credentials to access the panel</p>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Administrator Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="administrator@login.com"
                className="w-full pl-10 pr-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-navy focus:bg-white focus:border-brand focus:outline-none transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Security Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-10 pr-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-navy focus:bg-white focus:border-brand focus:outline-none transition"
              />
            </div>
          </div>

          {error ? (
            <div className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2.5">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            className="w-full py-3.5 rounded-xl bg-navy hover:bg-navy-light active:scale-[0.99] text-white text-sm font-bold shadow-lg shadow-navy/20 transition flex items-center justify-center gap-2"
          >
            <span>Access Admin Dashboard</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
          <span>BENEFIX v2.6</span>
          <ResetDemoButton />
        </div>
      </div>
    </div>
  );
}

/* "Reset Demo Data" is available on the login screen too (resetDemoData in the original). */
function ResetDemoButton() {
  const { updateState, rerender, showToast } = useStore();
  return (
    <button
      type="button"
      onClick={() => {
        updateState((draft) => {
          const fresh = JSON.parse(JSON.stringify(createInitialState()));
          Object.assign(draft, fresh);
        });
        rerender();
        showToast("Demo data restored to defaults", "success");
      }}
      className="text-brand font-semibold hover:underline"
    >
      Reset Demo Data
    </button>
  );
}
