import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CreateOrganizationCard } from "@/features/organization/components/create-organization-card";
import { Link } from "@/i18n/navigation";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState, isMissingOrganization } from "@/server/bff-pages/failure";

import { fetchLeaseAnnexes } from "../server/bylaws.service";
import { fetchLease, fetchLeaseLanguage, fetchLeases, fetchLeasesByBuilding } from "../server/leases.service";
import { fetchLeaseLedger } from "../server/ledger.service";
import { fetchLeaseSchedule } from "../server/schedule.service";
import { fetchLeaseSigning } from "../server/signing.service";
import { fetchLeaseForm } from "../server/tal-form.service";
import { AnnexesPanel } from "./annexes-panel";
import { CreateLeaseButton } from "./create-lease-button";
import { InvitationsPanel } from "./invitations-panel";
import { InviteAllTenants } from "./invite-all-tenants";
import { LanguagePanel } from "./language-panel";
import { LedgerPanel } from "./ledger-panel";
import { PartiesEditor } from "./parties-editor";
import { SchedulePanel } from "./schedule-panel";
import { SigningPanel } from "./signing-panel";
import { TalFormPanel } from "./tal-form-panel";
import { TermsEditor } from "./terms-editor";

async function crumbs(title: string) {
  const tNav = await getTranslations("shell.nav.items");
  return [{ label: tNav("dashboard"), href: "/dashboard" as const }, { label: title }];
}

/** The leases of the organization; a lease is started from its unit. */
export async function LeasesRoute() {
  const [t, tPortfolio, locale] = await Promise.all([
    getTranslations("leases"),
    getTranslations("portfolio"),
    getLocale(),
  ]);
  const header = (
    <PageHeader title={t("title")} description={t("description")} breadcrumbs={await crumbs(t("title"))} />
  );
  try {
    const groups = await fetchLeasesByBuilding(locale);
    return (
      <>
        {header}
        {groups.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("empty")}</p>
        ) : (
          <div className="grid gap-4">
            <InviteAllTenants />
            {groups.map((group) => (
              <details key={group.buildingId} open className="rounded-lg border">
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 p-4 text-sm font-medium">
                  <span>{group.displayName}</span>
                  <span className="text-muted-foreground font-normal">
                    {t("byBuilding.count", { count: group.leases.length })}
                  </span>
                </summary>
                <ul className="grid gap-2 p-4 pt-0">
                  {group.leases.map((lease) => (
                    <li key={lease.id}>
                      <Link
                        href={`/leases/${lease.id}` as `/${string}`}
                        className="hover:bg-muted block rounded-lg border p-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm">
                            <span className="font-medium">{t("byBuilding.unit", { label: lease.unitLabel })}</span>
                            {" · "}
                            {lease.tenants.join(", ") || t("noTenant")}
                          </span>
                          <Badge variant="outline">{t(`status.${lease.status}`)}</Badge>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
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
          <Callout tone="warning">{tPortfolio(`states.${failureState(error)}`)}</Callout>
        )}
      </>
    );
  }
}

/** One lease: its parties (FR-LEASE-05). */
export async function LeaseRoute({ id }: { id: string }) {
  const [t, tPortfolio, locale] = await Promise.all([
    getTranslations("leases"),
    getTranslations("portfolio"),
    getLocale(),
  ]);
  try {
    const [lease, language, annexes, signing, ledger, talForm, schedule] = await Promise.all([
      fetchLease(id, locale),
      fetchLeaseLanguage(id, locale),
      fetchLeaseAnnexes(id, locale),
      fetchLeaseSigning(id, locale),
      fetchLeaseLedger(id, locale),
      fetchLeaseForm(id, locale),
      fetchLeaseSchedule(id, locale),
    ]);
    const title = t("one.title");
    return (
      <>
        <PageHeader
          title={title}
          description={t(`status.${lease.status}`)}
          breadcrumbs={[
            ...(await crumbs(t("title"))).slice(0, 1),
            { label: t("title"), href: "/leases" as const },
            { label: title },
          ]}
        />
        <PartiesEditor lease={lease} />
        <TermsEditor lease={lease} />
        <TalFormPanel lease={lease} view={talForm} />
        <InvitationsPanel lease={lease} />
        <AnnexesPanel lease={lease} annexes={annexes} />
        <SigningPanel lease={lease} signing={signing} />
        <LedgerPanel leaseId={lease.id} ledger={ledger} businessDate={signing.businessDate} />
        <SchedulePanel schedule={schedule} />
        <LanguagePanel leaseId={lease.id} language={language} />
      </>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, `/leases/${id}`);
    return (
      <>
        <PageHeader title={t("title")} breadcrumbs={await crumbs(t("title"))} />
        <Callout tone="warning">{tPortfolio(`states.${failureState(error)}`)}</Callout>
      </>
    );
  }
}

/** The leases panel of a unit, with the way to start a draft (FR-LEASE-05). */
export async function UnitLeases({ unitId }: { unitId: string }) {
  const [t, tPortfolio, locale] = await Promise.all([
    getTranslations("leases"),
    getTranslations("portfolio"),
    getLocale(),
  ]);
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
    return <Callout tone="warning">{tPortfolio(`states.${failureState(error)}`)}</Callout>;
  }
}
