import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { PageHeader } from "@/components/layout/page-header";
import { Link } from "@/i18n/navigation";
import { failureState } from "@/server/bff-pages/failure";

import { previewLease, previewLedger } from "../lib/tenant-preview";
import { fetchLease } from "../server/leases.service";
import { fetchLeaseLedger } from "../server/ledger.service";
import { TenantLeaseCard } from "./tenant-lease-card";
import { TenantLedger } from "./tenant-ledger";

/**
 * FR-TEN-01 AC-9 "Voir comme le locataire": the landlord reads one party's view of the lease, built from the
 * landlord's own lease data. Read only: no action of the tenant can be taken from here, and nothing is shown that
 * the landlord's lease page does not already hold.
 */
export async function TenantPreviewRoute({ id, personId }: { id: string; personId: string }) {
  const [t, tPortfolio, tNav, locale] = await Promise.all([
    getTranslations("leases"),
    getTranslations("portfolio"),
    getTranslations("shell.nav.items"),
    getLocale(),
  ]);
  const leaseHref = `/leases/${id}` as `/${string}`;
  const crumbs = [
    { label: tNav("leases"), href: "/leases" as const },
    { label: t("one.title"), href: leaseHref },
    { label: t("preview.title") },
  ];
  try {
    const lease = await fetchLease(id, locale);
    const view = previewLease(lease, personId);
    if (!view) {
      return (
        <>
          <PageHeader title={t("preview.title")} breadcrumbs={crumbs} />
          <Callout tone="warning">{t("preview.notParty")}</Callout>
        </>
      );
    }
    const party = lease.parties.find((one) => one.personId === personId);
    const ledger = view.role === "OCCUPANT" ? null : previewLedger(await fetchLeaseLedger(id, locale), view.role);
    return (
      <>
        <PageHeader title={t("preview.title")} description={t(`status.${view.status}`)} breadcrumbs={crumbs} />
        <Callout tone="info" title={t("preview.bannerTitle", { name: party?.legalName ?? "" })}>
          {t("preview.banner")}{" "}
          <Link className="underline" href={leaseHref}>
            {t("preview.back")}
          </Link>
        </Callout>
        <TenantLeaseCard lease={view} />
        {ledger ? <TenantLedger view={ledger} preview /> : null}
      </>
    );
  } catch (error) {
    return (
      <>
        <PageHeader title={t("preview.title")} breadcrumbs={crumbs} />
        <Callout tone="warning">{tPortfolio(`states.${failureState(error)}`)}</Callout>
      </>
    );
  }
}
