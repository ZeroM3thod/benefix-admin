"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PanelShell from "@/components/PanelShell";
import PageClient from "@/components/views/SalaryRankForm";

function Inner() {
  const sp = useSearchParams();
  const rankId = sp.get("id") ?? null;

  return (
    <PanelShell>
      <PageClient rankId={rankId} />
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
