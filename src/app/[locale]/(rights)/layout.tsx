import type { ReactNode } from "react";

import { PublicShell } from "@/components/layout/public-shell";
import { RegisterServiceWorker } from "@/components/pwa/register-service-worker";

/** FR-TEN-06 BR-9: "Mes droits" is public, for visitors and signed-in parties alike. */
export default function RightsLayout({ children }: { children: ReactNode }) {
  return (
    <PublicShell>
      <RegisterServiceWorker />
      {children}
    </PublicShell>
  );
}
