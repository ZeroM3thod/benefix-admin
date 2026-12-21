"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/* Root route "/" — send the admin to their dashboard (or the sign-in page). */
export default function RootRedirect() {
  const router = useRouter();

  useEffect(() => {
    let cached: unknown = null;
    try {
      cached = JSON.parse(window.localStorage.getItem("sv_admin_cache:admin_me") ?? "null");
    } catch {
      cached = null;
    }
    router.replace(cached && (cached as { ok?: boolean }).ok ? "/dashboard" : "/login");
  }, [router]);

  return null;
}
