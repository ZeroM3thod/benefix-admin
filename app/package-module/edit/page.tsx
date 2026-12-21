"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PanelShell from "@/components/PanelShell";
import PageClient from "@/components/views/PackageEdit";

function Inner() {
  const sp = useSearchParams();
  const id = sp.get("id") ?? "new";

  return (
    <PanelShell>
      <PageClient id={id} />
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
