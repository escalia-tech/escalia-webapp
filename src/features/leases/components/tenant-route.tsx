import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { PageHeader } from "@/components/layout/page-header";
import { RightsLink } from "@/components/legal/rights-link";
import { Badge } from "@/components/ui/badge";
import { TenantNotices } from "@/features/notices/components/tenant-notices";
import { fetchTenantNotices } from "@/features/notices/server/notices.service";
import { fetchTenantPaymentMethod } from "@/features/payment-methods/server/payment-methods.service";
import { TenantRentCard } from "@/features/rent-payments/components/tenant-rent-card";
import { fetchTenantRent } from "@/features/rent-payments/server/rent-payments.service";
import { TenantEntryNotices } from "@/features/showings/components/tenant-entry-notices";
import { fetchEntryNotices } from "@/features/showings/server/showings.service";
import { Link } from "@/i18n/navigation";
import { failureState } from "@/server/bff-pages/failure";

import { fetchTenantAnnexes, fetchTenantDocuments } from "../server/bylaws.service";
import { fetchTenantHome, fetchTenantLanguage, fetchTenantLease, fetchTenantLeases } from "../server/leases.service";
import { fetchTenantLedger } from "../server/ledger.service";
import { fetchMessageThread } from "../server/messages.service";
import { fetchTenantReceipts, fetchTenantStatements } from "../server/receipts.service";
import { fetchRentSplit } from "../server/rent-split.service";
import { fetchTenantSchedule } from "../server/schedule.service";
import { fetchTenantSigning } from "../server/signing.service";
import { AcceptInvitationForm } from "./accept-invitation-form";
import { LanguageChoice } from "./language-choice";
import { MessagesPanel } from "./messages-panel";
import { RentSplitPanel } from "./rent-split-panel";
import { TenantSchedule } from "./schedule-panel";
import { TenantAnnexes } from "./tenant-annexes";
import { TenantDocuments } from "./tenant-documents";
import { TenantHome } from "./tenant-home";
import { TenantLeaseCard } from "./tenant-lease-card";
import { TenantLedger } from "./tenant-ledger";
import { TenantReceipts } from "./tenant-receipts";
import { TenantSigning } from "./tenant-signing";

async function crumbs(title: string) {
  const tNav = await getTranslations("shell.nav.items");
  return [{ label: tNav("dashboard"), href: "/dashboard" as const }, { label: title }];
}

/** The leases the signed-in person joined (FR-TEN-01). */
export async function TenantLeasesRoute() {
  const [t, tPortfolio, locale] = await Promise.all([
    getTranslations("leases"),
    getTranslations("portfolio"),
    getLocale(),
  ]);
  const header = (
    <PageHeader
      title={t("tenant.title")}
      description={t("tenant.description")}
      breadcrumbs={await crumbs(t("tenant.title"))}
      actions={<RightsLink />}
    />
  );
  try {
    const leases = await fetchTenantLeases(locale);
    return (
      <>
        {header}
        {leases.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("tenant.empty")}</p>
        ) : (
          <ul className="grid gap-3">
            {leases.map((lease) => (
              <li key={lease.leaseId}>
                <Link
                  href={`/tenant/${lease.leaseId}` as `/${string}`}
                  className="hover:bg-muted block rounded-lg border p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium">{t(`roles.${lease.role}`)}</span>
                    <Badge variant="outline">{t(`status.${lease.status}`)}</Badge>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  } catch (error) {
    return (
      <>
        {header}
        <Callout tone="warning">{tPortfolio(`states.${failureState(error)}`)}</Callout>
      </>
    );
  }
}

/** One joined lease: a tenant of a signed lease sees their share and who answers for the rent (BR-4). */
export async function TenantLeaseRoute({ id }: { id: string }) {
  const [t, tPortfolio, locale] = await Promise.all([
    getTranslations("leases"),
    getTranslations("portfolio"),
    getLocale(),
  ]);
  try {
    const lease = await fetchTenantLease(id, locale);
    const [
      home,
      language,
      annexes,
      documents,
      signing,
      ledger,
      schedule,
      split,
      receipts,
      statements,
      thread,
      notices,
      rent,
      entryNotices,
      method,
    ] = await Promise.all([
      fetchTenantHome(id, locale),
      lease.role === "OCCUPANT" ? undefined : fetchTenantLanguage(id, locale),
      fetchTenantAnnexes(id, locale),
      fetchTenantDocuments(id, locale),
      lease.role === "OCCUPANT" ? undefined : fetchTenantSigning(id, locale),
      lease.role === "OCCUPANT" ? undefined : fetchTenantLedger(id, locale),
      lease.role === "TENANT" ? fetchTenantSchedule(id, locale) : null,
      lease.role === "TENANT" ? fetchRentSplit(id, locale, true) : undefined,
      lease.role === "TENANT" ? fetchTenantReceipts(id, locale) : undefined,
      lease.role === "TENANT" ? fetchTenantStatements(id, locale) : null,
      lease.role === "TENANT" ? fetchMessageThread(id, locale, true) : undefined,
      fetchTenantNotices(locale),
      lease.role === "TENANT" ? fetchTenantRent(id, locale) : null,
      fetchEntryNotices(locale),
      lease.role === "TENANT" ? fetchTenantPaymentMethod(id, locale) : null,
    ]);
    return (
      <>
        <PageHeader
          title={t("one.title")}
          description={t(`status.${lease.status}`)}
          breadcrumbs={[
            ...(await crumbs(t("tenant.title"))).slice(0, 1),
            { label: t("tenant.title"), href: "/tenant" as const },
            { label: t("one.title") },
          ]}
          actions={<RightsLink />}
        />
        {rent ? <TenantRentCard rent={rent} method={method} /> : null}
        <TenantHome home={home} />
        <TenantLeaseCard lease={lease} />
        {entryNotices ? <TenantEntryNotices notices={entryNotices} /> : null}
        {notices ? <TenantNotices notices={notices} /> : null}
        <TenantAnnexes leaseId={id} annexes={annexes} />
        <TenantDocuments leaseId={id} documents={documents} />
        {signing ? <TenantSigning view={signing} /> : null}
        {schedule ? <TenantSchedule schedule={schedule} /> : null}
        {split !== undefined ? <RentSplitPanel leaseId={id} split={split} tenant /> : null}
        {thread !== undefined ? <MessagesPanel leaseId={id} thread={thread} tenant /> : null}
        {ledger ? <TenantLedger view={ledger} /> : null}
        {receipts !== undefined ? <TenantReceipts leaseId={id} receipts={receipts} statements={statements} /> : null}
        {language ? <LanguageChoice leaseId={id} state={language} /> : null}
      </>
    );
  } catch (error) {
    return (
      <>
        <PageHeader title={t("tenant.title")} breadcrumbs={await crumbs(t("tenant.title"))} />
        <Callout tone="warning">{tPortfolio(`states.${failureState(error)}`)}</Callout>
      </>
    );
  }
}

/** The page behind an invitation link: the form that joins the lease. */
export async function InvitationRoute({ token }: { token: string }) {
  const t = await getTranslations("leases");
  return (
    <>
      <PageHeader title={t("accept.title")} breadcrumbs={await crumbs(t("accept.title"))} />
      <AcceptInvitationForm token={token} />
    </>
  );
}
