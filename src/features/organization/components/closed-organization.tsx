import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { failureState } from "@/server/bff-pages/failure";

import { fetchOrganizationClosure } from "../server/organization.service";
import { ReopenOrganizationButton } from "./reopen-organization-button";

function longDate(at: string | null | undefined, locale: string): string {
  return at
    ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "America/Toronto" }).format(new Date(at))
    : "";
}

/**
 * FR-PORT-07: what every page of a closed organization shows its members. The owner can reopen it during the grace
 * period; after it, the page only says that it can no longer be reopened.
 */
export async function ClosedOrganization({ name }: { name: string }) {
  const [t, locale] = await Promise.all([getTranslations("organization.closure.closed"), getLocale()]);
  try {
    const closure = await fetchOrganizationClosure(locale);
    const graceEnds = longDate(closure.graceEndsAt, locale);
    const ended = closure.state === "ENDED";
    return (
      <div className="mx-auto grid max-w-2xl gap-6 py-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("title", { name })}</CardTitle>
            <CardDescription>
              {closure.closedBy === "PLATFORM" ? t("byPlatform") : t("byOwner")}{" "}
              {longDate(closure.closedAt, locale) ? t("on", { date: longDate(closure.closedAt, locale) }) : null}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm">
            {ended ? (
              <Callout tone="warning">{t("ended")}</Callout>
            ) : (
              <>
                <p>{t("kept", { date: graceEnds })}</p>
                <p className="text-muted-foreground">
                  {t("renters", { date: longDate(closure.readableUntil, locale) })}
                </p>
              </>
            )}
            {closure.canReopen ? <ReopenOrganizationButton graceEnds={graceEnds} /> : null}
            {!closure.canReopen && !ended ? <p className="text-muted-foreground">{t("ownerOnly")}</p> : null}
            <p className="text-muted-foreground">{t("other")}</p>
          </CardContent>
        </Card>
      </div>
    );
  } catch (error) {
    return <Callout tone="warning">{t(`states.${failureState(error)}`)}</Callout>;
  }
}
