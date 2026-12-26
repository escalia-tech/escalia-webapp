"use client";

import { ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

/** Where the security settings show the authenticator app; the setup opens there. */
export const AUTHENTICATOR_APP_SETTINGS = "/settings/security?setup=authenticator-app#authenticator-app";

/**
 * Shown once after a sign-in with the email code, when Escalia recommends the authenticator app. A recommendation
 * only: "Not now" goes on to where the person was going, and the email code keeps working.
 */
export function AuthenticatorAppPrompt({ continueTo }: { continueTo: string }) {
  const t = useTranslations("auth.authenticatorPrompt");

  // Full navigation either way, so the new HttpOnly cookies are used for the first authenticated render.
  return (
    <section aria-labelledby="authenticator-prompt-title" className="space-y-4">
      <div className="flex items-start gap-3">
        <ShieldCheck aria-hidden="true" className="text-primary mt-0.5 size-6 shrink-0" />
        <div className="space-y-1">
          <h2 id="authenticator-prompt-title" className="text-base font-semibold">
            {t("title")}
          </h2>
          <p className="text-muted-foreground text-sm">{t("body")}</p>
        </div>
      </div>
      <ul className="text-muted-foreground list-disc space-y-1 ps-9 text-sm">
        <li>{t("reasonPhishing")}</li>
        <li>{t("reasonOffline")}</li>
        <li>{t("reasonMinutes")}</li>
      </ul>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button type="button" className="sm:flex-1" onClick={() => window.location.assign(AUTHENTICATOR_APP_SETTINGS)}>
          {t("setUp")}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="sm:flex-1"
          onClick={() => window.location.assign(continueTo)}
        >
          {t("notNow")}
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">{t("later")}</p>
    </section>
  );
}
