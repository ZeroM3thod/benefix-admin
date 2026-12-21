"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { StoreProvider, useStore } from "@/lib/store";
import { useApi } from "@/lib/useApi";
import Toasts from "@/components/ui/Toasts";
import CashbackModal from "@/components/ui/CashbackModal";

type MeResponse = { ok: true; admin: { id: string; email: string } };

/* =========================================================================
   PANEL SHELL — wraps every admin route page:
   StoreProvider + session guard + toast container + cashback modal root.
   The admin session is validated against the SAME D1 database backend
   (GET /api/admin/me). Unauthenticated visitors are redirected to /login.
   ========================================================================= */
function Guard({ onLoginRoute, children }: { onLoginRoute: boolean; children: React.ReactNode }) {
  const router = useRouter();
  const { tick, resetTo } = useStore();
  const me = useApi<MeResponse>("admin_me", "/api/admin/me");

  const authed = me.data?.ok === true;

  useEffect(() => {
    if (me.loading) return;
    if (onLoginRoute) {
      if (authed) resetTo("admin-dashboard");
      return;
    }
    if (!authed) router.replace("/login");
  }, [me.loading, authed, onLoginRoute, router, resetTo]);

  /* Render immediately (cached session paints instantly); the guard
     redirects as soon as the check settles. */
  return <div className="app-shell flex flex-col">{children}</div>;
}

export default function PanelShell({
  onLoginRoute = false,
  children,
}: {
  onLoginRoute?: boolean;
  children: React.ReactNode;
}) {
  return (
    <StoreProvider>
      <Guard onLoginRoute={onLoginRoute}>{children}</Guard>
      {/* Toast Notification Container */}
      <Toasts />
      {/* Cashback Modal Root (ONLY permitted modal in the entire app) */}
      <CashbackModal />
    </StoreProvider>
  );
}
