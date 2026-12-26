import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { ClearOfflineCache } from "@/components/pwa/offline-support";
import { AuthHeading } from "@/features/auth/components/auth-heading";
import { DemoEntry } from "@/features/auth/components/demo-entry";
import { DevSignIn } from "@/features/auth/components/dev-sign-in";
import { LoginForm } from "@/features/auth/components/login-form";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { safeReturnTo } from "@/lib/return-to";
import { hasBffSession } from "@/server/auth/bff-session";
import { getAuthProviderStatus, getSession } from "@/server/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.login");
  return { title: t("title") };
}

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ returnTo?: string | string[]; reauthenticate?: string | string[] }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  // User-controlled: only an in-app path is accepted.
  const returnTo = safeReturnTo(query.returnTo, "/dashboard");
  // The core asked for a recent sign-in (FR-TEN-02): the form shows even to someone signed in.
  const reauthenticate = query.reauthenticate === "1";
  // Already signed in, here and at the BFF: skip the form. A webapp session whose BFF session is gone shows the form.
  if (!reauthenticate && (await getSession()) && (await hasBffSession(locale))) {
    redirect({ href: returnTo, locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale });
  }
  const t = await getTranslations("auth.login");
  const { providerConfigured, demoAvailable, devSignInAvailable } = getAuthProviderStatus();

  return (
    <>
      <ClearOfflineCache />
      <AuthHeading title={t("title")} subtitle={t("subtitle")} />
      {reauthenticate ? <Callout tone="info">{t("reauthenticate")}</Callout> : null}
      {/* UX audit PR-13: the way in that works comes first; the email form says up front that it is not live yet. */}
      {devSignInAvailable ? <DevSignIn returnTo={returnTo} /> : null}
      {/* UX audit C4: the demo is the seeded organization on the real stack, offered wherever it can open. */}
      {demoAvailable ? <DemoEntry returnTo={returnTo} /> : null}
      {providerConfigured ? null : <Callout tone="info">{t("notAvailable")}</Callout>}
      <LoginForm enabled={providerConfigured} returnTo={returnTo} />
    </>
  );
}
