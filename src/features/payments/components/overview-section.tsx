import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { SectionError } from "@/components/feedback/section-error";
import { InfoTooltip } from "@/components/shared/info-tooltip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchBuildingContracts } from "@/features/contracts/server/contracts.service";
import { Link } from "@/i18n/navigation";
import { formatMoney, formatMonth } from "@/lib/format";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState } from "@/server/bff-pages/failure";
import { settle } from "@/server/bff-pages/sections";

import { fetchOverview } from "../server/payments.service";

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** The finance cards of one building: rent of the month, lateness, credit, occupancy and the latest late leases. */
export async function OverviewSection({ buildingId }: { buildingId: string }) {
  const [t, tPayments, locale] = await Promise.all([
    getTranslations("payments.overview"),
    getTranslations("payments"),
    getLocale(),
  ]);
  const money = (cents: number) => formatMoney(cents, locale) ?? "";
  try {
    const [page, contracts] = await Promise.all([
      fetchOverview(buildingId, locale),
      settle(fetchBuildingContracts(buildingId, locale)),
    ]);
    return (
      <section aria-labelledby="overview-title" className="grid gap-4">
        <div>
          <h2 id="overview-title" className="text-lg font-semibold">
            {t("title")}
          </h2>
          <p className="text-muted-foreground text-sm">
            {t("month", { month: formatMonth(page.month, locale, "long") })}
          </p>
        </div>
        {page.unavailable.length > 0 ? (
          <Callout tone="warning">
            {tPayments("partial", {
              sources: page.unavailable
                .map((source) => (tPayments.has(`sources.${source}`) ? tPayments(`sources.${source}`) : source))
                .join(", "),
            })}
          </Callout>
        ) : null}
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1">
                {t("rent.title")}
                <InfoTooltip label={t("rent.title")}>{t("rent.info")}</InfoTooltip>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {page.rent ? (
                <dl className="grid grid-cols-3 gap-3">
                  <Figure label={t("rent.charged")} value={money(page.rent.chargedCents)} />
                  <Figure label={t("rent.received")} value={money(page.rent.receivedCents)} />
                  <Figure label={t("rent.gap")} value={money(page.rent.gapCents)} />
                </dl>
              ) : (
                <p className="text-muted-foreground text-sm">{t("empty")}</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("late.title")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1 text-sm">
              <p className="text-lg font-semibold">{t("late.units", { count: page.late.units })}</p>
              {page.late.units > 0 ? (
                <>
                  <p>{t("late.total", { amount: money(page.late.totalCents) })}</p>
                  <p>{t("late.longest", { days: page.late.longestDays })}</p>
                </>
              ) : null}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("credit.title")}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-lg font-semibold tabular-nums">{money(page.creditCents)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("occupation.title")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1 text-sm">
              <p>{t("occupation.rented", { count: page.occupation.rented })}</p>
              <p>{t("occupation.vacant", { count: page.occupation.vacant })}</p>
              <p>{t("occupation.ending", { count: page.occupation.endingWithinSixMonths })}</p>
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>{t("recurring.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            {contracts.ok ? (
              <dl className="grid gap-3 sm:grid-cols-2">
                <Figure label={t("recurring.monthlyCost")} value={money(contracts.value.costs.monthlyCents)} />
                <Figure
                  label={t("recurring.netEstimate")}
                  value={page.rent ? money(page.rent.receivedCents - contracts.value.costs.monthlyCents) : t("empty")}
                />
              </dl>
            ) : (
              <SectionError title={t("recurring.title")} />
            )}
            {contracts.ok ? <p className="text-muted-foreground mt-2 text-sm">{t("recurring.note")}</p> : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("latest.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            {page.latest.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("latest.none")}</p>
            ) : (
              <ul className="grid gap-2">
                {page.latest.map((item) => (
                  <li key={item.leaseId}>
                    <Link
                      href={`/leases/${item.leaseId}` as `/${string}`}
                      aria-label={t("latest.open", { unit: item.unitLabel })}
                      className="underline"
                    >
                      {t("latest.line", {
                        unit: item.unitLabel,
                        amount: money(item.balanceCents),
                        days: item.daysLate,
                      })}
                    </Link>
                    <span className="text-muted-foreground ml-2 text-sm">{item.tenants.join(", ")}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, `/buildings/${buildingId}`);
    return <Callout tone="warning">{tPayments(`states.${failureState(error)}`)}</Callout>;
  }
}
