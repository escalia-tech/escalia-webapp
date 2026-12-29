import { Suspense } from "react";

import { Building2, CircleDollarSign, DoorOpen, HandCoins } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";

import { ChartCard } from "@/components/charts/chart-card";
import { RentTrendChart } from "@/components/charts/rent-trend-chart";
import { Callout } from "@/components/feedback/callout";
import { PageHeader } from "@/components/layout/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { homePath, navAudience } from "@/config/navigation";
import { TodayArrearsCard } from "@/features/arrears/components/today-arrears-card";
import { KpiCard } from "@/features/dashboard/components/kpi-card";
import { RealKpis, RealMetrics } from "@/features/dashboard/components/real-metrics";
import { SetupCard } from "@/features/dashboard/components/setup-card";
import { TodoCard } from "@/features/dashboard/components/todo-card";
import { UnitsBarChart } from "@/features/dashboard/components/units-bar-chart";
import { type DashboardView, fromBff } from "@/features/dashboard/lib/dashboard-view";
import { fetchDashboard } from "@/features/dashboard/server/dashboard.service";
import { UnreadMessagesCard } from "@/features/leases/components/unread-messages-card";
import { CreateOrganizationCard } from "@/features/organization/components/create-organization-card";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { formatMoney, formatMonth, formatNumber } from "@/lib/format";
import { isApplicationError } from "@/lib/observability/errors/application-error";
import { fetchShell, withoutOrganization } from "@/server/auth/shell";
import { isMissingOrganization } from "@/server/bff-pages/failure";
import { getServerEnv } from "@/server/config/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard");
  return { title: t("title") };
}

export default async function DashboardPage() {
  const [t, tCommon, locale] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("common"),
    getLocale(),
  ]);
  if (!getServerEnv().bffBaseUrl) {
    return (
      <>
        <PageHeader title={t("title")} description={t("descriptionReal")} breadcrumbs={[{ label: t("title") }]} />
        <Callout tone="warning">{tCommon("states.notConnected")}</Callout>
      </>
    );
  }
  // A person who is only a lease party has no landlord dashboard: their home is "Mes baux".
  const shell = await fetchShell(locale);
  if (homePath(navAudience(shell?.user.roles ?? null)) === "/tenant") {
    redirect({ href: "/tenant", locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale });
  }
  // With no organization yet, every figure would read "Non disponible": the page offers to create one instead.
  const view = withoutOrganization(shell)
    ? null
    : await loadView(locale).catch((error: unknown) => {
        if (isMissingOrganization(error)) return null;
        // The BFF session is gone while the webapp's remains: sign in again rather than show a server error.
        if (isApplicationError(error) && error.code === "auth.unauthenticated") {
          redirect({
            href: "/login?returnTo=%2Fdashboard",
            locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
          });
        }
        throw error;
      });
  if (view === null) {
    // FR-PORT-01 BR-1: a person without an organization starts by creating one.
    return (
      <>
        <PageHeader title={t("title")} description={t("descriptionReal")} breadcrumbs={[{ label: t("title") }]} />
        <CreateOrganizationCard />
      </>
    );
  }
  const { kpis, monthly, unitsByBuilding } = view;
  const unavailable = t("charts.table.unavailable");
  const first = monthly[0]?.month;
  const last = monthly.at(-1)?.month;

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("descriptionReal")}
        breadcrumbs={[{ label: t("title") }]}
        actions={
          <p className="text-muted-foreground text-sm">
            {t("period", { period: formatMonth(view.period, locale, "long") })}
          </p>
        }
      />

      {view.setup ? <SetupCard setup={view.setup} /> : null}

      <Suspense>
        <UnreadMessagesCard />
      </Suspense>

      {view.real ? <TodoCard real={view.real} /> : null}
      {view.real ? (
        <Suspense>
          <TodayArrearsCard locale={locale} />
        </Suspense>
      ) : null}

      <section aria-label={t("title")} className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard
          icon={Building2}
          label={t("kpi.buildings.label")}
          value={kpis.buildingCount === null ? unavailable : formatNumber(kpis.buildingCount, locale)}
          info={t("kpi.buildings.info")}
          infoLabel={t("kpi.buildings.label")}
        />
        <KpiCard
          icon={DoorOpen}
          label={t("kpi.units.label")}
          value={kpis.unitCount === null ? unavailable : formatNumber(kpis.unitCount, locale)}
          info={t("kpi.units.info")}
          infoLabel={t("kpi.units.label")}
        />
        <KpiCard
          icon={CircleDollarSign}
          label={t("kpi.rentDue.label")}
          value={(kpis.rentDueCents === null ? null : formatMoney(kpis.rentDueCents, locale)) ?? unavailable}
          info={t("kpi.rentDue.info")}
          infoLabel={t("kpi.rentDue.label")}
        />
        <KpiCard
          icon={HandCoins}
          label={t("kpi.rentReceived.label")}
          value={(kpis.rentReceivedCents === null ? null : formatMoney(kpis.rentReceivedCents, locale)) ?? unavailable}
          info={t("kpi.rentReceived.info")}
          infoLabel={t("kpi.rentReceived.label")}
          note={
            kpis.receivedMissingCount > 0
              ? t("kpi.rentReceived.missing", { count: kpis.receivedMissingCount })
              : undefined
          }
        />
        {view.real ? <RealKpis real={view.real} /> : null}
      </section>

      {view.real ? (
        <Suspense fallback={<ChartsFallback />}>
          <RealMetrics real={view.real} />
        </Suspense>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ChartCard
          className="lg:col-span-2"
          title={t("charts.rent.title")}
          description={t("charts.rent.description")}
          info={t("charts.rent.info")}
          infoLabel={t("charts.rent.title")}
          summary={t("charts.rent.summary", {
            count: monthly.length,
            from: first ? formatMonth(first, locale, "long") : "",
            to: last ? formatMonth(last, locale, "long") : "",
          })}
          tableToggleLabel={t("charts.table.toggle")}
          table={
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("charts.table.month")}</TableHead>
                  <TableHead className="text-right">{t("charts.rent.due")}</TableHead>
                  <TableHead className="text-right">{t("charts.rent.received")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monthly.map((row) => (
                  <TableRow key={row.month}>
                    <TableCell>{formatMonth(row.month, locale, "long")}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(row.dueCents, locale) ?? unavailable}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(row.receivedCents, locale) ?? unavailable}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          }
        >
          <RentTrendChart data={monthly} />
        </ChartCard>

        <ChartCard
          title={t("charts.units.title")}
          description={t("charts.units.description")}
          summary={t("charts.units.summary", { count: unitsByBuilding.length })}
          tableToggleLabel={t("charts.table.toggle")}
          table={
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("charts.table.building")}</TableHead>
                  <TableHead className="text-right">{t("charts.units.series")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {unitsByBuilding.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(row.unitCount, locale)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          }
        >
          <UnitsBarChart data={unitsByBuilding} />
        </ChartCard>
      </div>
    </>
  );
}

async function loadView(locale: string): Promise<DashboardView> {
  return fromBff(await fetchDashboard(locale), new Date().toISOString().slice(0, 7));
}

/** Placeholder for the real figures while they load: the page's shape stays put, so nothing jumps. */
function ChartsFallback() {
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2" aria-busy="true" aria-live="polite">
      {["cards", "arrears", "ending"].map((name) => (
        <div key={name} className="bg-muted h-48 animate-pulse rounded-xl lg:col-span-2" />
      ))}
    </div>
  );
}
