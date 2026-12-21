"use client";

import {
  Home,
  Lock,
  Wallet,
  User,
  AlertTriangle,
  ShieldAlert,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { getUserById } from "@/lib/helpers";
import UserTabHome from "@/components/user/UserTabHome";
import UserTabFDR from "@/components/user/UserTabFDR";
import UserTabWallet from "@/components/user/UserTabWallet";
import UserTabProfile from "@/components/user/UserTabProfile";
import UserSubViews from "@/components/user/UserSubViews";
import type { UserTab, User as MemberUser } from "@/lib/types";

/* =========================================================================
   USER IMPERSONATION ("VIEW AS LOGIN" — FULL USER APP EXPERIENCE)
   ========================================================================= */
const dockTabs: { name: UserTab; icon: React.ElementType }[] = [
  { name: "Home", icon: Home },
  { name: "Fixed Deposit", icon: Lock },
  { name: "Wallet", icon: Wallet },
  { name: "Profile", icon: User },
];

export default function UserApp({ externalUser }: { externalUser?: MemberUser }) {
  const { state, ui, setUi, goBack, rerender, showToast } = useStore();
  const user = externalUser ?? getUserById(state, ui.impersonateUserId ?? "");

  if (!user) {
    return (
      <div className="p-6 text-center">
        <button
          onClick={goBack}
          className="px-4 py-2 bg-navy text-white rounded-xl text-xs font-bold"
        >
          Exit to Admin
        </button>
      </div>
    );
  }

  const exitImpersonation = () => {
    setUi({ impersonateUserId: null, userSubView: null });
    goBack();
    showToast("Returned to Admin Panel");
  };

  const setUserTab = (tab: UserTab) => {
    setUi({ userTab: tab, userSubView: null });
    rerender();
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };

  const openUserSubView = (subView: string) => {
    setUi({ userSubView: subView as never });
    rerender();
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };

  const closeUserSubView = () => {
    setUi({ userSubView: null });
    rerender();
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };

  /* Sticky Red/Dark Admin Impersonation Banner at VERY TOP */
  const adminBanner = (
    <div className="sticky top-0 z-40 bg-gradient-to-r from-rose-700 to-navy-dark text-white px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-md">
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-2 h-2 rounded-full bg-rose-300 animate-pulse shrink-0"></span>
        <span className="text-[11px] font-bold truncate">Viewing as {user.name}</span>
      </div>
      <button
        onClick={exitImpersonation}
        className="px-2.5 py-1 rounded-lg bg-white text-rose-700 text-[11px] font-extrabold shrink-0 hover:bg-rose-50 transition"
      >
        Exit to Admin
      </button>
    </div>
  );

  /* If Suspended: block access with exact required message */
  if (user.status === "Suspended") {
    return (
      <div className="min-h-screen flex flex-col bg-canvas">
        {adminBanner}
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
          <div className="w-20 h-20 rounded-3xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-5 shadow-sm">
            <ShieldAlert className="w-10 h-10" />
          </div>
          <h2 className="text-lg font-extrabold text-navy mb-2">Your account has been suspended</h2>
          <p className="text-xs text-slate-500 max-w-xs leading-relaxed mb-6">
            Access to BENEFIX services for <span className="font-bold text-navy">{user.id}</span> is currently disabled by
            administration. Please contact support for assistance.
          </p>
          <button onClick={exitImpersonation} className="px-5 py-2.5 rounded-xl bg-navy text-white text-xs font-bold">
            Return to Admin View
          </button>
        </div>
      </div>
    );
  }

  let body: React.ReactNode;
  if (ui.userSubView) {
    body = (
      <UserSubViews
        user={user}
        subView={ui.userSubView}
        onClose={closeUserSubView}
      />
    );
  } else if (ui.userTab === "Home") {
    body = <UserTabHome user={user} onSubView={openUserSubView} />;
  } else if (ui.userTab === "Fixed Deposit") {
    body = <UserTabFDR user={user} />;
  } else if (ui.userTab === "Wallet") {
    body = <UserTabWallet user={user} onSubView={openUserSubView} />;
  } else {
    body = <UserTabProfile user={user} onSubView={openUserSubView} />;
  }

  return (
    <div className="min-h-screen flex flex-col pb-20 bg-canvas">
      {adminBanner}

      {user.status === "Hold" ? (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-[11px] font-bold text-amber-800 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Account on Hold — View only. Deposit, Withdraw &amp; Invest are restricted.</span>
        </div>
      ) : null}

      <div className="flex-1 animate-view">{body}</div>

      {/* Fixed Bottom Dockbar (4 Tabs) */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[460px] z-30 bg-white border-t border-slate-200 px-2 py-2 grid grid-cols-4 shadow-[0_-8px_24px_rgba(10,37,64,0.06)]">
        {dockTabs.map((t) => {
          const active = !ui.userSubView && ui.userTab === t.name;
          return (
            <button
              key={t.name}
              onClick={() => setUserTab(t.name)}
              className={`flex flex-col items-center justify-center gap-1 py-1 rounded-xl transition ${active ? "text-brand" : "text-slate-400 hover:text-navy"}`}
            >
              <t.icon className={`w-5 h-5 ${active ? "stroke-[2.5]" : ""}`} />
              <span className="text-[10px] font-bold">{t.name}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
