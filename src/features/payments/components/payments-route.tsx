import { hasLocale } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { SectionError } from "@/components/feedback/section-error";
import { StreamedSection } from "@/components/feedback/streamed-section";
import { Can } from "@/components/layout/nav-audience";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SearchableFormSelect } from "@/components/ui/combobox";
import { InfoTip } from "@/components/ui/info-tip";
import { Input } from "@/components/ui/input";
import { LinkTabs } from "@/components/ui/link-tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { homePath, navAudience } from "@/config/navigation";
import { ArrearsCases } from "@/features/arrears/components/arrears-cases";
import { fetchArrearsCases, fetchArrearsSettings } from "@/features/arrears/server/arrears.service";
import { CreateOrganizationCard } from "@/features/organization/components/create-organization-card";
import { PaymentsToConfirm } from "@/features/rent-payments/components/payments-to-confirm";
import { fetchDepositEmail, fetchPaymentsToConfirm } from "@/features/rent-payments/server/rent-payments.service";
import { Link, redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { formatCalendarDate } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { fetchShellRoles } from "@/server/auth/shell";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState, isMissingOrganization } from "@/server/bff-pages/failure";
import { settle } from "@/server/bff-pages/sections";

import { monthTotal, type PaymentsPage, type PaymentsQuery, parsePaymentsQuery } from "../schemas/payments.schema";
import { fetchPayments } from "../server/payments.service";
import { MobilePaymentCards } from "./mobile-payment-cards";
import { MonthCsvButton } from "./month-csv-button";

type RawQuery = Record<string, string | string[] | undefined>;

function href(query: PaymentsQuery, view: PaymentsQuery["view"]): `/${string}` {
  const params = new URLSearchParams();
  if (view === "month") params.set("view", "month");
  if (query.building) params.set("building", query.building);
  if (query.late) params.set("late", "true");
  if (query.q) params.set("q", query.q);
  if (query.month) params.set("month", query.month);
  const text = params.toString();
  return text ? `/payments?${text}` : "/payments";
}

/** The payments of the organization: balances by lease and one month by unit (FR-LEDG-06), fed by the BFF. */
export async function PaymentsRoute({ rawQuery }: { rawQuery: RawQuery }) {
  const [t, tNav, locale] = await Promise.all([
    getTranslations("payments"),
    getTranslations("shell.nav.items"),
    getLocale(),
  ]);
  const appLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  // A lease party has no landlord pages: their home is "Mes baux".
  if (homePath(navAudience(await fetchShellRoles(locale))) === "/tenant")
    redirect({ href: "/tenant", locale: appLocale });
  const query = parsePaymentsQuery(rawQuery);
  const header = (
    <PageHeader
      title={t("title")}
      description={t("description")}
      breadcrumbs={[{ label: tNav("dashboard"), href: "/dashboard" }, { label: t("title") }]}
    />
  );
  const sections = Promise.all([
    settle(fetchPaymentsToConfirm(locale)),
    settle(fetchDepositEmail(locale)),
    settle(fetchArrearsCases(locale)),
    settle(fetchArrearsSettings(locale)),
  ]);
  let data: PaymentsPage;
  try {
    data = await fetchPayments(query, locale);
  } catch (error) {
    redirectIfUnauthenticated(error, locale, "/payments");
    return (
      <>
        {header}
        {isMissingOrganization(error) ? (
          <CreateOrganizationCard />
        ) : (
          <Callout tone="warning">{t(`states.${failureState(error)}`)}</Callout>
        )}
      </>
    );
  }
  // UX B1: the overview shows as soon as the payments page is in; payments to confirm and arrears stream in above it.
  return (
    <>
      {header}
      <div className="grid gap-5">
        <StreamedSection load={sections} rows={3}>
          {([toConfirm, deposit, arrears, settings]) => {
            const signals = toConfirm.ok ? toConfirm.value : null;
            const depositEmail = deposit.ok ? deposit.value : null;
            const cases = arrears.ok ? arrears.value : null;
            const arrearsSettings = settings.ok ? settings.value : null;
            return (
              <>
                {signals === null ? <SectionError title={t("toConfirm.title")} /> : null}
                {signals?.length ? (
                  <Can flag="canRecordPayments">
                    <PaymentsToConfirm
                      signals={signals}
                      depositEmailSet={depositEmail === null ? null : Boolean(depositEmail.email)}
                    />
                  </Can>
                ) : null}
                {depositEmail === null ? <SectionError title={t("depositEmail.title")} /> : null}
                {cases === null ? <SectionError title={t("arrears.title")} /> : null}
                {cases?.length ? <ArrearsCases cases={cases} settings={arrearsSettings} /> : null}
                {arrearsSettings === null ? <SectionError title={t("arrears.threshold.title")} /> : null}
              </>
            );
          }}
        </StreamedSection>
        <Overview data={data} query={query} locale={locale} />
      </div>
    </>
  );
}

async function Overview({ data, query, locale }: { data: PaymentsPage; query: PaymentsQuery; locale: string }) {
  const t = await getTranslations("payments");
  const unavailable = t("unavailable");
  const buildings = [...new Map(data.rows.map((row) => [row.buildingId, row.buildingName])).entries()];
  return (
    <div className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Figure label={t("totals.owed")} value={formatMoney(data.totals.owedCents, locale) ?? unavailable} />
        <Figure label={t("totals.credit")} value={formatMoney(data.totals.creditCents, locale) ?? unavailable} />
        <Figure label={t("totals.late")} value={String(data.totals.lateLeases)} />
      </div>
      {data.totals.missingLeases > 0 ? (
        <Callout tone="warning">{t("totals.missing", { count: data.totals.missingLeases })}</Callout>
      ) : null}
      {data.unavailable.length > 0 ? (
        <Callout tone="warning">
          {t("partial", {
            sources: data.unavailable
              .map((source) => (t.has(`sources.${source}`) ? t(`sources.${source}`) : source))
              .join(", "),
          })}
        </Callout>
      ) : null}

      <LinkTabs
        label={t("views.label")}
        current={query.view}
        tabs={(["balances", "month"] as const).map((view) => ({
          key: view,
          href: href(query, view) as `/${string}`,
          label: t(`views.${view}`),
        }))}
      />

      <form method="get" className="flex flex-wrap items-end gap-3">
        {query.view === "month" ? <input type="hidden" name="view" value="month" /> : null}
        <div className="grid gap-1 text-sm">
          <span>{t("filters.building")}</span>
          <SearchableFormSelect
            id="payments-building"
            name="building"
            defaultValue={query.building ?? ""}
            placeholder={t("filters.allBuildings")}
            searchLabel={t("filters.searchBuilding")}
            emptyLabel={t("filters.noBuildingMatch")}
            ariaLabel={t("filters.building")}
            options={[
              { value: "", label: t("filters.allBuildings") },
              ...buildings.map(([id, name]) => ({ value: id, label: name })),
            ]}
          />
        </div>
        <div className="grid gap-1 text-sm">
          <label htmlFor="payments-q">{t("filters.search")}</label>
          <Input
            id="payments-q"
            name="q"
            defaultValue={query.q ?? ""}
            placeholder={t("filters.searchPlaceholder")}
            maxLength={40}
          />
        </div>
        {query.view === "month" ? (
          <div className="grid gap-1 text-sm">
            <label htmlFor="payments-month">{t("filters.month")}</label>
            <Input id="payments-month" type="month" name="month" defaultValue={data.month} />
          </div>
        ) : (
          <div className="flex items-center gap-2 pb-2 text-sm">
            <input id="payments-late" type="checkbox" name="late" value="true" defaultChecked={query.late} />
            <label htmlFor="payments-late">{t("filters.late")}</label>
          </div>
        )}
        <Button type="submit" variant="outline">
          {t("filters.apply")}
        </Button>
      </form>

      {query.view === "month" ? (
        <MonthTable data={data} locale={locale} />
      ) : (
        <BalancesTable
          data={data}
          filtered={query.building !== undefined || query.late || query.q !== undefined}
          locale={locale}
        />
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-muted-foreground text-sm font-medium">{label}</CardTitle>
      </CardHeader>
      <CardContent className="text-2xl font-semibold tabular-nums">{value}</CardContent>
    </Card>
  );
}

async function BalancesTable({ data, filtered, locale }: { data: PaymentsPage; filtered: boolean; locale: string }) {
  const t = await getTranslations("payments");
  const unavailable = t("unavailable");
  if (data.rows.length === 0) {
    return (
      <Callout tone="info">
        {filtered ? t("balances.noMatch") : t("balances.empty")}{" "}
        {filtered ? null : (
          <Link className="underline" href="/leases">
            {t("balances.emptyAction")}
          </Link>
        )}
      </Callout>
    );
  }
  return (
    <>
      <MobilePaymentCards
        label={t("balances.caption")}
        items={data.rows.map((row) => ({
          key: row.leaseId,
          title: `${row.buildingName} · ${row.unitLabel}`,
          href: `/leases/${row.leaseId}`,
          openLabel: t("balances.open", { unit: row.unitLabel }),
          fields: [
            { label: t("balances.columns.tenants"), value: row.tenants.join(", ") || unavailable },
            {
              label: t("balances.columns.balance"),
              value: formatMoney(row.balanceCents ?? null, locale) ?? unavailable,
            },
            { label: t("balances.columns.credit"), value: formatMoney(row.creditCents ?? null, locale) ?? unavailable },
            { label: t("balances.columns.daysLate"), value: row.daysLate ?? unavailable },
            {
              label: t("balances.columns.lastPayment"),
              value: row.lastPaymentOn
                ? `${formatCalendarDate(row.lastPaymentOn, locale)} · ${formatMoney(row.lastPaymentCents ?? null, locale) ?? unavailable}${row.lastPaidLateDays ? ` · ${t("paidLate", { days: row.lastPaidLateDays })}` : ""}`
                : t("balances.noPayment"),
            },
          ],
        }))}
      />
      <div className="hidden sm:block">
        <Table>
          <caption className="sr-only">{t("balances.caption")}</caption>
          <TableHeader>
            <TableRow>
              <TableHead className="bg-background sticky left-0 z-10">{t("balances.columns.building")}</TableHead>
              <TableHead>{t("balances.columns.unit")}</TableHead>
              <TableHead>{t("balances.columns.tenants")}</TableHead>
              <TableHead className="text-right">
                {t("balances.columns.balance")}
                <InfoTip help="ledger.balance" term={t("balances.columns.balance")} />
              </TableHead>
              <TableHead className="text-right">
                {t("balances.columns.credit")}
                <InfoTip help="ledger.credit" term={t("balances.columns.credit")} />
              </TableHead>
              <TableHead className="text-right">
                {t("balances.columns.daysLate")}
                <InfoTip help="ledger.daysLate" term={t("balances.columns.daysLate")} />
              </TableHead>
              <TableHead>{t("balances.columns.lastPayment")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((row) => (
              <TableRow key={row.leaseId} className="relative">
                <TableCell className="bg-background sticky left-0 z-10">{row.buildingName}</TableCell>
                <TableCell>
                  <Link
                    className="underline after:absolute after:inset-0"
                    href={`/leases/${row.leaseId}`}
                    aria-label={t("balances.open", { unit: row.unitLabel })}
                  >
                    {row.unitLabel}
                  </Link>
                </TableCell>
                <TableCell>{row.tenants.join(", ")}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatMoney(row.balanceCents ?? null, locale) ?? unavailable}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatMoney(row.creditCents ?? null, locale) ?? unavailable}
                </TableCell>
                <TableCell className="text-right tabular-nums">{row.daysLate ?? unavailable}</TableCell>
                <TableCell>
                  {row.lastPaymentOn
                    ? `${formatCalendarDate(row.lastPaymentOn, locale)} · ${formatMoney(row.lastPaymentCents ?? null, locale) ?? unavailable}`
                    : t("balances.noPayment")}
                  {row.lastPaidLateDays ? (
                    <span className="block text-sm">{t("paidLate", { days: row.lastPaidLateDays })}</span>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

async function MonthTable({ data, locale }: { data: PaymentsPage; locale: string }) {
  const t = await getTranslations("payments");
  const unavailable = t("unavailable");
  if (data.months.length === 0) return <Callout tone="info">{t("month.empty")}</Callout>;
  const charged = monthTotal(data.months, "chargedCents");
  const received = monthTotal(data.months, "receivedCents");
  const difference = monthTotal(data.months, "differenceCents");
  const monthLabel = t("month.caption", { month: data.month });
  return (
    <div className="grid gap-3">
      <p className="text-muted-foreground text-sm">{t("month.note")}</p>
      <div className="flex justify-end">
        <MonthCsvButton rows={data.months} month={data.month} />
      </div>
      <MobilePaymentCards
        label={monthLabel}
        items={[
          ...data.months.map((row) => ({
            key: `${row.buildingName}-${row.unitLabel}`,
            title: `${row.buildingName} · ${row.unitLabel}${row.vacant ? ` (${t("month.vacant")})` : ""}`,
            fields: [
              {
                label: t("month.columns.charged"),
                value: row.vacant ? unavailable : (formatMoney(row.chargedCents ?? null, locale) ?? unavailable),
              },
              {
                label: t("month.columns.received"),
                value: row.vacant ? unavailable : (formatMoney(row.receivedCents ?? null, locale) ?? unavailable),
              },
              {
                label: t("month.columns.difference"),
                value: row.vacant ? unavailable : (formatMoney(row.differenceCents ?? null, locale) ?? unavailable),
              },
              {
                label: t("month.columns.dueOn"),
                value: row.settled?.dueOn ? formatCalendarDate(row.settled.dueOn, locale) : unavailable,
              },
              {
                label: t("month.columns.paidOn"),
                value: row.settled?.paidOn
                  ? `${formatCalendarDate(row.settled.paidOn, locale)}${row.settled.lateDays ? ` · ${t("paidLate", { days: row.settled.lateDays })}` : ""}`
                  : row.lastPaymentOn
                    ? formatCalendarDate(row.lastPaymentOn, locale)
                    : unavailable,
              },
            ],
          })),
          {
            key: "total",
            title: t("month.total"),
            fields: [
              { label: t("month.columns.charged"), value: formatMoney(charged, locale) ?? unavailable },
              { label: t("month.columns.received"), value: formatMoney(received, locale) ?? unavailable },
              { label: t("month.columns.difference"), value: formatMoney(difference, locale) ?? unavailable },
            ],
          },
        ]}
      />
      <div className="hidden sm:block">
        <Table>
          <caption className="sr-only">{monthLabel}</caption>
          <TableHeader>
            <TableRow>
              <TableHead className="bg-background sticky left-0 z-10">{t("month.columns.building")}</TableHead>
              <TableHead>{t("month.columns.unit")}</TableHead>
              <TableHead className="text-right">{t("month.columns.charged")}</TableHead>
              <TableHead className="text-right">{t("month.columns.received")}</TableHead>
              <TableHead className="text-right">{t("month.columns.difference")}</TableHead>
              <TableHead>
                {t("month.columns.dueOn")}
                <InfoTip help="ledger.dueOn" term={t("month.columns.dueOn")} />
              </TableHead>
              <TableHead>
                {t("month.columns.paidOn")}
                <InfoTip help="ledger.paidOn" term={t("month.columns.paidOn")} />
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.months.map((row) => (
              <TableRow key={`${row.buildingName}-${row.unitLabel}`}>
                <TableCell className="bg-background sticky left-0 z-10">{row.buildingName}</TableCell>
                <TableCell>{row.vacant ? `${row.unitLabel} (${t("month.vacant")})` : row.unitLabel}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.vacant ? "" : (formatMoney(row.chargedCents ?? null, locale) ?? unavailable)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.vacant ? "" : (formatMoney(row.receivedCents ?? null, locale) ?? unavailable)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.vacant ? "" : (formatMoney(row.differenceCents ?? null, locale) ?? unavailable)}
                </TableCell>
                <TableCell>{row.settled?.dueOn ? formatCalendarDate(row.settled.dueOn, locale) : ""}</TableCell>
                <TableCell>
                  {row.settled?.paidOn
                    ? formatCalendarDate(row.settled.paidOn, locale)
                    : row.lastPaymentOn
                      ? formatCalendarDate(row.lastPaymentOn, locale)
                      : ""}
                  {row.settled?.lateDays ? (
                    <span className="block text-sm">{t("paidLate", { days: row.settled.lateDays })}</span>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
            <TableRow className="font-medium">
              <TableCell colSpan={2} className="bg-background sticky left-0 z-10">
                {t("month.total")}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(charged, locale) ?? unavailable}</TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(received, locale) ?? unavailable}</TableCell>
              <TableCell className="text-right tabular-nums">
                {formatMoney(difference, locale) ?? unavailable}
              </TableCell>
              <TableCell />
              <TableCell />
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
