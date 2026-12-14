import { FileSignature } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { EmptyState } from "@/components/feedback/empty-state";
import { SectionError } from "@/components/feedback/section-error";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { LeaseReminderSettingsPanel } from "@/features/arrears/components/lease-reminder-settings-panel";
import { fetchLeaseReminderSettings } from "@/features/arrears/server/arrears.service";
import { ImportedLeaseSignatures } from "@/features/imports/components/lease-batches-route";
import { LeaseMoveOutPanel } from "@/features/move-out/components/lease-move-out";
import { fetchLeaseMoveOut } from "@/features/move-out/server/move-out.service";
import { CreateOrganizationCard } from "@/features/organization/components/create-organization-card";
import { LeasePaymentMethodsPanel } from "@/features/payment-methods/components/lease-payment-methods-panel";
import { fetchLeasePaymentMethods } from "@/features/payment-methods/server/payment-methods.service";
import { parsePaymentsQuery } from "@/features/payments/schemas/payments.schema";
import { fetchPayments } from "@/features/payments/server/payments.service";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/format";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState, isMissingOrganization } from "@/server/bff-pages/failure";
import { settle } from "@/server/bff-pages/sections";

import { leaseSectionOpen } from "../schemas/lease-sections";
import { filterLeaseGroups, LEASE_STATUSES, type LeasesByBuilding, parseLeasesQuery } from "../schemas/leases.schema";
import { renewable } from "../schemas/renewal-notices.schema";
import { fetchAnonymizedTotals } from "../server/anonymized-totals.service";
import { fetchLeaseAnnexes } from "../server/bylaws.service";
import { fetchLeaseEvents } from "../server/lease-events.service";
import { fetchLeaseLetters } from "../server/lease-letters.service";
import { fetchLeaseWithPlace } from "../server/lease-place";
import { fetchLeaseLanguage, fetchLeases, fetchLeasesByBuilding } from "../server/leases.service";
import { fetchLeaseLedger } from "../server/ledger.service";
import { fetchMessageThread } from "../server/messages.service";
import { fetchLeaseReceipts, fetchLeaseStatements } from "../server/receipts.service";
import { fetchLeaseCalculations, fetchLeaseNotices } from "../server/renewal-notices.service";
import { fetchRentSplit } from "../server/rent-split.service";
import { fetchLeaseSchedule } from "../server/schedule.service";
import { fetchLeaseSigning } from "../server/signing.service";
import { fetchLeaseForm } from "../server/tal-form.service";
import { AnnexesPanel } from "./annexes-panel";
import { AnonymizedTotalsCard } from "./anonymized-totals-card";
import { CreateLeaseButton } from "./create-lease-button";
import { InvitationsPanel } from "./invitations-panel";
import { InviteAllTenants } from "./invite-all-tenants";
import { LanguagePanel } from "./language-panel";
import { LeaseEventsPanel } from "./lease-events-panel";
import { LeaseLettersPanel } from "./lease-letters-panel";
import { LeaseSectionsBar } from "./lease-sections-bar";
import { LeaseSectionBlock, LeaseSummary } from "./lease-summary";
import { LedgerPanel } from "./ledger-panel";
import { MessagesPanel } from "./messages-panel";
import { PartiesEditor } from "./parties-editor";
import { ReceiptsPanel } from "./receipts-panel";
import { RenewalNoticePanel } from "./renewal-notice-panel";
import { RenewalsSection } from "./renewals-section";
import { RentSplitPanel } from "./rent-split-panel";
import { SchedulePanel } from "./schedule-panel";
import { SigningPanel } from "./signing-panel";
import { TalFormPanel } from "./tal-form-panel";
import { TermsEditor } from "./terms-editor";

async function crumbs(title: string) {
  const tNav = await getTranslations("shell.nav.items");
  return [{ label: tNav("dashboard"), href: "/dashboard" as const }, { label: title }];
}

/** What the payments page knows of a lease's money: its balance and days late (UX audit PR-13). */
export type LeaseMoney = Map<string, { balanceCents: number | null | undefined; daysLate: number | null | undefined }>;

/** The leases of one group as a list of links; each says its unit, tenants, status and, when known, its balance. */
export function LeaseRows({
  leases,
  className,
  money,
}: {
  leases: LeasesByBuilding[number]["leases"];
  className?: string;
  money?: LeaseMoney;
}) {
  const t = useTranslations("leases");
  const locale = useLocale();
  return (
    <ul className={`grid gap-2 ${className ?? ""}`}>
      {leases.map((lease) => {
        const figures = money?.get(lease.id);
        const balance = figures?.balanceCents ? formatMoney(figures.balanceCents, locale) : null;
        return (
          <li key={lease.id}>
            <Link
              href={`/leases/${lease.id}` as `/${string}`}
              className="hover:bg-muted block min-h-11 rounded-lg border p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm">
                  <span className="font-medium">{t("byBuilding.unit", { label: lease.unitLabel })}</span>
                  {" · "}
                  {lease.tenants.join(", ") || t("noTenant")}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {balance ? (
                    <span className="text-sm tabular-nums">{t("rows.balance", { amount: balance })}</span>
                  ) : null}
                  {figures?.daysLate ? (
                    <Badge variant="destructive">{t("rows.late", { days: figures.daysLate })}</Badge>
                  ) : null}
                  <Badge variant="outline">{t(`status.${lease.status}`)}</Badge>
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** The leases of one building, for its "Baux" tab. */
export async function BuildingLeases({ buildingId }: { buildingId: string }) {
  const [t, tCommon, locale] = await Promise.all([getTranslations("leases"), getTranslations("common"), getLocale()]);
  try {
    const [groups, anonymized] = await Promise.all([
      fetchLeasesByBuilding(locale),
      fetchAnonymizedTotals(buildingId, locale),
    ]);
    const group = groups.find((candidate) => candidate.buildingId === buildingId);
    return (
      <>
        {!group || group.leases.length === 0 ? (
          <EmptyState
            icon={FileSignature}
            title={t("byBuilding.none")}
            description={t("byBuilding.noneHint")}
            className="py-8"
          />
        ) : (
          <LeaseRows leases={group.leases} />
        )}
        <AnonymizedTotalsCard totals={anonymized} />
      </>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, `/buildings/${buildingId}?tab=leases`);
    return <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>;
  }
}

/** The leases of the organization; a lease is started from its unit. */
export async function LeasesRoute({ rawQuery = {} }: { rawQuery?: Record<string, string | string[] | undefined> }) {
  const [t, tCommon, locale] = await Promise.all([getTranslations("leases"), getTranslations("common"), getLocale()]);
  const header = (
    <PageHeader
      title={t("title")}
      description={t("description")}
      breadcrumbs={await crumbs(t("title"))}
      actions={<InviteAllTenants />}
    />
  );
  try {
    const all = await fetchLeasesByBuilding(locale);
    const query = parseLeasesQuery(rawQuery);
    const groups = filterLeaseGroups(all, query);
    const total = all.reduce((sum, group) => sum + group.leases.length, 0);
    const toConfirm = all.reduce(
      (sum, group) => sum + group.leases.filter((lease) => lease.status === "RECORDED").length,
      0,
    );
    // The count of late leases is the payments page's own figure; the header goes on without it if that page fails.
    const payments = await fetchPayments(parsePaymentsQuery({}), locale).catch(() => undefined);
    const late = payments?.totals.lateLeases;
    const money: LeaseMoney = new Map(
      (payments?.rows ?? []).map((row) => [row.leaseId, { balanceCents: row.balanceCents, daysLate: row.daysLate }]),
    );
    return (
      <>
        {header}
        {total === 0 ? (
          <EmptyState
            icon={FileSignature}
            title={t("empty")}
            description={t("emptyHint")}
            actions={
              <Button asChild>
                <Link href="/imports">{t("emptyAction")}</Link>
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4">
            <p className="text-muted-foreground text-sm">
              {t("summary", { count: total, toConfirm })}
              {late ? (
                <>
                  {" · "}
                  <Link href="/payments?late=true" className="text-foreground underline underline-offset-4">
                    {t("lateLink", { count: late })}
                  </Link>
                </>
              ) : null}
            </p>
            <RenewalsSection />
            <form method="get" className="flex flex-wrap items-end gap-3">
              <div className="grid gap-1 text-sm">
                <label htmlFor="leases-status">{t("filters.status")}</label>
                <NativeSelect id="leases-status" name="status" defaultValue={query.status ?? ""}>
                  <option value="">{t("filters.allStatuses")}</option>
                  {LEASE_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {t(`status.${status}`)}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="grid gap-1 text-sm">
                <label htmlFor="leases-q">{t("filters.search")}</label>
                <Input
                  id="leases-q"
                  name="q"
                  defaultValue={query.q ?? ""}
                  placeholder={t("filters.searchPlaceholder")}
                  maxLength={40}
                />
              </div>
              <Button type="submit" variant="outline">
                {t("filters.apply")}
              </Button>
            </form>
            {groups.length === 0 ? <p className="text-muted-foreground text-sm">{t("filters.none")}</p> : null}
            {groups.map((group) => (
              <details key={group.buildingId} open className="rounded-lg border">
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 p-4 text-sm font-medium">
                  <span>{group.displayName}</span>
                  <span className="text-muted-foreground font-normal">
                    {t("byBuilding.count", { count: group.leases.length })}
                  </span>
                </summary>
                <LeaseRows leases={group.leases} className="p-4 pt-0" money={money} />
              </details>
            ))}
          </div>
        )}
      </>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, "/leases");
    return (
      <>
        {header}
        {isMissingOrganization(error) ? (
          <CreateOrganizationCard />
        ) : (
          <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>
        )}
      </>
    );
  }
}

/** One lease: its parties (FR-LEASE-05). */
export async function LeaseRoute({ id }: { id: string }) {
  const [t, tCommon, locale] = await Promise.all([getTranslations("leases"), getTranslations("common"), getLocale()]);
  try {
    const { lease, place } = await fetchLeaseWithPlace(id, locale);
    const [
      language,
      annexes,
      signing,
      ledger,
      talForm,
      schedule,
      events,
      letters,
      split,
      receipts,
      statements,
      thread,
      paymentMethods,
      reminderSettings,
      tPayments,
      tPaymentMethods,
      notices,
      calculations,
      moveOut,
    ] = await Promise.all([
      settle(fetchLeaseLanguage(id, locale)),
      settle(fetchLeaseAnnexes(id, locale)),
      settle(fetchLeaseSigning(id, locale)),
      settle(fetchLeaseLedger(id, locale)),
      settle(fetchLeaseForm(id, locale)),
      settle(fetchLeaseSchedule(id, locale)),
      settle(fetchLeaseEvents(id, locale)),
      settle(fetchLeaseLetters(id, locale)),
      settle(fetchRentSplit(id, locale)),
      settle(fetchLeaseReceipts(id, locale)),
      settle(fetchLeaseStatements(id, locale)),
      settle(fetchMessageThread(id, locale)),
      settle(fetchLeasePaymentMethods(id, locale)),
      settle(fetchLeaseReminderSettings(id, locale)),
      getTranslations("payments.arrears.leaseSettings"),
      getTranslations("payments.methods.lease"),
      renewable(lease.status) ? settle(fetchLeaseNotices(id, locale)) : undefined,
      renewable(lease.status) ? settle(fetchLeaseCalculations(id, lease.unitId, locale)) : undefined,
      settle(fetchLeaseMoveOut(id, locale)),
    ]);
    const title = t("one.title");
    const failed = (name: string) => <SectionError title={name} />;
    return (
      <div className="grid gap-6">
        <PageHeader
          title={place ? t("pageTitle", { place }) : title}
          description={t(`status.${lease.status}`)}
          breadcrumbs={[
            ...(await crumbs(t("title"))).slice(0, 1),
            { label: t("title"), href: "/leases" as const },
            { label: title },
          ]}
        />
        <LeaseSummary
          lease={lease}
          place={place}
          balanceCents={ledger.ok ? ledger.value.balanceCents : undefined}
          locale={locale}
        />
        {moveOut.ok && moveOut.value ? (
          <LeaseMoveOutPanel
            view={moveOut.value}
            today={(signing.ok ? signing.value.businessDate : undefined) ?? new Date().toISOString().slice(0, 10)}
          />
        ) : null}
        <LeaseSectionsBar />
        <LeaseSectionBlock id="parties" open={leaseSectionOpen(lease.status, "parties")}>
          {lease.status === "RECORDED" ? <ImportedLeaseSignatures leaseId={lease.id} /> : null}
          <PartiesEditor lease={lease} />
          <TermsEditor lease={lease} />
          {talForm.ok ? <TalFormPanel lease={lease} view={talForm.value} /> : failed(t("tal.title"))}
        </LeaseSectionBlock>
        <LeaseSectionBlock id="signature" open={leaseSectionOpen(lease.status, "signature")}>
          {signing.ok ? <SigningPanel lease={lease} signing={signing.value} /> : failed(t("signing.title"))}
          {annexes.ok ? <AnnexesPanel lease={lease} annexes={annexes.value} /> : failed(t("annexes.title"))}
          {letters.ok ? <LeaseLettersPanel lease={lease} letters={letters.value} /> : failed(t("letters.title"))}
        </LeaseSectionBlock>
        <LeaseSectionBlock id="money" open={leaseSectionOpen(lease.status, "money")}>
          {notices?.ok && lease.terms ? (
            <RenewalNoticePanel
              leaseId={lease.id}
              currentRentCents={lease.terms.rentCents}
              notices={notices.value}
              calculations={calculations?.ok ? calculations.value : []}
            />
          ) : null}
          {ledger.ok ? (
            <LedgerPanel
              leaseId={lease.id}
              ledger={ledger.value}
              businessDate={signing.ok ? signing.value.businessDate : undefined}
            />
          ) : (
            failed(t("ledger.title"))
          )}
          {!paymentMethods.ok
            ? failed(tPaymentMethods("title"))
            : paymentMethods.value && <LeasePaymentMethodsPanel leaseId={lease.id} view={paymentMethods.value} />}
          {reminderSettings.ok ? (
            <LeaseReminderSettingsPanel leaseId={lease.id} settings={reminderSettings.value} />
          ) : (
            failed(tPayments("title"))
          )}
          {receipts.ok && statements.ok ? (
            <ReceiptsPanel
              leaseId={lease.id}
              receipts={receipts.value}
              statements={statements.value}
              names={Object.fromEntries(lease.parties.map((one) => [one.personId, one.legalName]))}
            />
          ) : (
            failed(t("receipts.title"))
          )}
          {schedule.ok ? <SchedulePanel schedule={schedule.value} leaseId={lease.id} /> : failed(t("schedule.title"))}
          {split.ok ? <RentSplitPanel leaseId={lease.id} split={split.value} /> : failed(t("split.title"))}
        </LeaseSectionBlock>
        <LeaseSectionBlock id="communication" open={leaseSectionOpen(lease.status, "communication")}>
          <InvitationsPanel lease={lease} />
          {thread.ok ? <MessagesPanel leaseId={lease.id} thread={thread.value} /> : failed(t("messages.title"))}
          {events.ok ? <LeaseEventsPanel leaseId={lease.id} events={events.value} /> : failed(t("events.title"))}
        </LeaseSectionBlock>
        <LeaseSectionBlock id="settings" open={leaseSectionOpen(lease.status, "settings")}>
          {language.ok ? <LanguagePanel leaseId={lease.id} language={language.value} /> : failed(t("language.title"))}
        </LeaseSectionBlock>
      </div>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, `/leases/${id}`);
    return (
      <>
        <PageHeader title={t("title")} breadcrumbs={await crumbs(t("title"))} />
        <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>
      </>
    );
  }
}

/** The leases panel of a unit, with the way to start a draft (FR-LEASE-05). */
export async function UnitLeases({ unitId }: { unitId: string }) {
  const [t, tCommon, locale] = await Promise.all([getTranslations("leases"), getTranslations("common"), getLocale()]);
  try {
    const leases = await fetchLeases(locale, unitId);
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
          <CardDescription>{t("unitDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {leases.length === 0 ? <p className="text-muted-foreground text-sm">{t("empty")}</p> : null}
          <ul className="grid gap-2 text-sm">
            {leases.map((lease) => (
              <li key={lease.id} className="flex items-center justify-between gap-3">
                <Link href={`/leases/${lease.id}` as `/${string}`} className="underline">
                  {lease.parties.find((one) => one.role === "TENANT")?.legalName ?? t("noTenant")}
                </Link>
                <Badge variant="outline">{t(`status.${lease.status}`)}</Badge>
              </li>
            ))}
          </ul>
          <CreateLeaseButton unitId={unitId} />
        </CardContent>
      </Card>
    );
  } catch (error) {
    return <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>;
  }
}

/** The people on the leases in force of one unit: tenants, occupants and guarantors, with how to reach them. */
export async function UnitOccupants({ unitId }: { unitId: string }) {
  const [t, tCommon, locale] = await Promise.all([getTranslations("leases"), getTranslations("common"), getLocale()]);
  try {
    const inForce = (await fetchLeases(locale, unitId)).filter((lease) =>
      ["SIGNED", "ACTIVE", "RECORDED"].includes(lease.status),
    );
    const people = inForce.flatMap((lease) => lease.parties.map((party) => ({ leaseId: lease.id, party })));
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("unitOccupants.title")}</CardTitle>
          <CardDescription>{t("unitOccupants.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          {people.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {t("unitOccupants.none")} {t("unitOccupants.noneHint")}
            </p>
          ) : (
            <ul className="grid gap-2 text-sm">
              {people.map(({ leaseId, party }) => (
                <li key={`${leaseId}-${party.personId}`} className="flex flex-wrap items-center justify-between gap-3">
                  <span>
                    <Link href={`/leases/${leaseId}` as `/${string}`} className="font-medium underline">
                      {party.legalName}
                    </Link>
                    <span className="text-muted-foreground ml-2">
                      {party.email || party.phone || t("unitOccupants.noContact")}
                    </span>
                  </span>
                  <Badge variant="outline">{t(`roles.${party.role}`)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    );
  } catch (error) {
    return <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>;
  }
}
