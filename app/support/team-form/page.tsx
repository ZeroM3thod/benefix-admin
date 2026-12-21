"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PanelShell from "@/components/PanelShell";
import PageClient from "@/components/views/SupportTeamForm";

function Inner() {
  const sp = useSearchParams();
  const teamId = sp.get("id") ?? null;

  return (
    <PanelShell>
      <PageClient teamId={teamId} />
    </PanelShell>
  );
}

export default function Page() {
  /* ?param routes need a Suspense boundary for the static export. */
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
