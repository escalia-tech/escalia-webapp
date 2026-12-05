import type { ReactNode } from "react";

import { ArrowLeftIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { PublicShell } from "@/components/layout/public-shell";
import { RegisterServiceWorker } from "@/components/pwa/register-service-worker";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/server/auth/session";

/**
 * FR-TEN-06 BR-9: "Mes droits" is public, for visitors and signed-in parties alike. A signed-in person gets a way back
 * to their own pages (UX audit PR-13).
 */
export default async function RightsLayout({ children }: { children: ReactNode }) {
  const [session, t] = await Promise.all([getSession(), getTranslations("rights")]);
  return (
    <PublicShell>
      <RegisterServiceWorker />
      {session ? (
        <Link
          href="/dashboard"
          className="text-primary mb-4 inline-flex min-h-11 items-center gap-1 text-sm underline-offset-4 hover:underline"
        >
          <ArrowLeftIcon className="size-4" aria-hidden />
          {t("backToApp")}
        </Link>
      ) : null}
      {children}
    </PublicShell>
  );
}
