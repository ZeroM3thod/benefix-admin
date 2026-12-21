"use client";

import PanelShell from "@/components/PanelShell";
import PageClient from "@/components/views/AdminLogin";

export default function Page() {
  return (
    <PanelShell onLoginRoute>
      <PageClient />
    </PanelShell>
  );
}
