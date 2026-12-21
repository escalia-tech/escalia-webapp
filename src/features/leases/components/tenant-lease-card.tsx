import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import type { TenantLease } from "../schemas/leases.schema";

/** The card a party reads at the top of their lease; the landlord's preview shows the same one (FR-TEN-01 AC-9). */
export async function TenantLeaseCard({ lease }: { lease: TenantLease }) {
  const [t, locale, format] = await Promise.all([getTranslations("leases"), getLocale(), getFormatter()]);
  const english = locale.startsWith("en");
  const summary = english ? lease.solidaritySummary?.en : lease.solidaritySummary?.fr;
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>{t(`roles.${lease.role}`)}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {lease.access === "PENDING" ? <Callout tone="info">{t("tenant.pending")}</Callout> : null}
        {lease.leftOn ? (
          <Callout tone="info" data-testid="tenant-left-on">
            {t("tenant.leftOn", {
              on: format.dateTime(new Date(`${lease.leftOn}T12:00:00Z`), { dateStyle: "long", timeZone: "UTC" }),
            })}
          </Callout>
        ) : null}
        {summary ? (
          <div>
            <div className="text-muted-foreground">{t("tenant.summary")}</div>
            <p>{summary}</p>
          </div>
        ) : null}
        {lease.guarantee ? (
          <div data-testid="tenant-guarantee">
            <div className="text-muted-foreground">{t("tenant.guarantee.title")}</div>
            <p className="font-medium">
              {t("tenant.guarantee.of", {
                names:
                  lease.guarantee.guaranteedTenants.length > 0
                    ? format.list(lease.guarantee.guaranteedTenants, { type: "conjunction" })
                    : t("tenant.guarantee.all"),
              })}
            </p>
            <p>
              {t("tenant.guarantee.terms", {
                scope: t(`guarantee.scopes.${lease.guarantee.scope}`),
                duration: t(`guarantee.durations.${lease.guarantee.duration}`),
              })}
            </p>
            {lease.guarantee.maxAmountCents !== null && lease.guarantee.maxAmountCents !== undefined ? (
              <p>
                {t("tenant.guarantee.max", {
                  amount: format.number(lease.guarantee.maxAmountCents / 100, { style: "currency", currency: "CAD" }),
                })}
              </p>
            ) : null}
          </div>
        ) : null}
        {lease.shareBasisPoints !== null && lease.shareBasisPoints !== undefined ? (
          <div>
            <div className="text-muted-foreground">{t("tenant.share")}</div>
            <p>{format.number(lease.shareBasisPoints / 10000, { style: "percent", maximumFractionDigits: 2 })}</p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
