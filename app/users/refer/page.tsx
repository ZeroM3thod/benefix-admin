"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PanelShell from "@/components/PanelShell";
import PageClient from "@/components/views/UserReferLevel";

function Inner() {
  const sp = useSearchParams();
  const userId = sp.get("id") ?? "";
  const level = Number(sp.get("level") ?? "1") || 1;

  return (
    <PanelShell>
      <PageClient userId={userId} level={level} />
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
