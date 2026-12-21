"use client";

import { Suspense } from "react";
import PanelShell from "@/components/PanelShell";
import PageClient from "@/components/user/UserAppImpersonate";

export default function Page() {
  /* ?id=<user id> route needs a Suspense boundary for the static export. */
  return (
    <Suspense fallback={null}>
      <PanelShell>
        <PageClient />
      </PanelShell>
    </Suspense>
  );
}
