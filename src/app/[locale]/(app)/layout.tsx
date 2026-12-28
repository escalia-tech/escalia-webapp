import type { ReactNode } from "react";

import { cookies, headers } from "next/headers";

import { hasLocale } from "next-intl";

import { AppShell } from "@/components/layout/app-shell";
import { navAudience } from "@/config/navigation";
import { getNotifications } from "@/features/notifications/server/notifications.service";
import { ClosedOrganization } from "@/features/organization/components/closed-organization";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { COOKIE_NAMES } from "@/lib/cookies";
import { PATH_HEADER, safeReturnTo } from "@/lib/return-to";
import { getSession } from "@/server/auth/session";
import { closedOrganization, fetchShell } from "@/server/auth/shell";

/**
 * Authenticated application area. Access control happens HERE (server side), not in the proxy and
 * not by hiding menu items: without a session the visitor is redirected to the public login screen.
 * Only the explicit demo session can exist today (no identity provider has been selected).
 */
export default async function AppLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const resolvedLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;

  const session = await getSession();
  if (!session) {
    // Sign in, then come back to the page that was asked for (an invitation link, for one).
    const asked = safeReturnTo((await headers()).get(PATH_HEADER), "/dashboard");
    redirect({ href: `/login?returnTo=${encodeURIComponent(asked)}`, locale: resolvedLocale });
    return null;
  }

  const [cookieStore, notifications, shell] = await Promise.all([
    cookies(),
    getNotifications(resolvedLocale),
    fetchShell(resolvedLocale),
  ]);
  const defaultSidebarOpen = cookieStore.get(COOKIE_NAMES.sidebar)?.value !== "false";
  // FR-PORT-07: the members of a closed organization see only its closed page (the core refuses the rest anyway).
  const closed = closedOrganization(shell);

  return (
    <AppShell
      defaultSidebarOpen={defaultSidebarOpen}
      user={{ displayName: session.user.displayName, initials: session.user.initials, kind: session.kind }}
      notifications={notifications}
      navAudience={navAudience(shell?.user.roles ?? null, shell)}
      offline={{ sessionKey: session.id, renderedAt: new Date().toISOString() }}
    >
      {closed ? <ClosedOrganization name={closed.name} /> : children}
    </AppShell>
  );
}
