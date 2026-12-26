import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AuthenticatorAppSection } from "@/features/settings/components/authenticator-app-section";
import { getServerEnv } from "@/server/config/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings.security");
  return { title: t("title") };
}

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ setup?: string }> }) {
  const t = await getTranslations("settings.security");
  // The authenticator app exists only with Escalia's own sign-in screens (Tisseria mode).
  const accountSignIn = getServerEnv().accountSignInEnabled;
  const { setup } = await searchParams;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {accountSignIn ? (
          <AuthenticatorAppSection startSetup={setup === "authenticator-app"} />
        ) : (
          <>
            <Callout tone="warning" title={t("providerTitle")}>
              {t("providerBody")}
            </Callout>
            <section aria-labelledby="security-session" className="space-y-1">
              <h2 id="security-session" className="text-sm font-semibold">
                {t("sessionTitle")}
              </h2>
              <p className="text-muted-foreground text-sm">{t("sessionBody")}</p>
            </section>
          </>
        )}
      </CardContent>
    </Card>
  );
}
