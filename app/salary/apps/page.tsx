"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PanelShell from "@/components/PanelShell";
import PageClient from "@/components/views/SalaryApps";

function Inner() {
  const sp = useSearchParams();
  const type = (sp.get("type") as "cash" | "monthly") ?? "cash";

  return (
    <PanelShell>
      <PageClient type={type} />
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
