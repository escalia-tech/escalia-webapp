import type { ReactNode } from "react";

import { HomeIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { EmptyState } from "@/components/feedback/empty-state";
import { SectionError } from "@/components/feedback/section-error";
import { PageHeader } from "@/components/layout/page-header";
import { RightsLink } from "@/components/legal/rights-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LinkTabs } from "@/components/ui/link-tabs";
import { TenantMoveOutCard } from "@/features/move-out/components/tenant-move-out";
import { finalBalance } from "@/features/move-out/schemas/move-out.schema";
import { fetchTenantMoveOut } from "@/features/move-out/server/move-out.service";
import { TenantNonRenewalCard } from "@/features/non-renewal/components/tenant-non-renewal";
import { fetchTenantNonRenewal } from "@/features/non-renewal/server/non-renewal.service";
import { TenantNotices } from "@/features/notices/components/tenant-notices";
import { fetchTenantNotices } from "@/features/notices/server/notices.service";
import { fetchTenantPaymentMethod } from "@/features/payment-methods/server/payment-methods.service";
import { TenantPaymentPlanCard } from "@/features/rent-payments/components/tenant-payment-plan-card";
import { TenantRentCard } from "@/features/rent-payments/components/tenant-rent-card";
import { fetchTenantPaymentPlanProgress, fetchTenantRent } from "@/features/rent-payments/server/rent-payments.service";
import { TenantEntryNotices } from "@/features/showings/components/tenant-entry-notices";
import { fetchEntryNotices } from "@/features/showings/server/showings.service";
import { Link, redirect } from "@/i18n/navigation";
import { isApplicationError } from "@/lib/observability/errors/application-error";
import { hasBffSession } from "@/server/auth/bff-session";
import { failureState } from "@/server/bff-pages/failure";
import { type Loaded, settle } from "@/server/bff-pages/sections";

import { bylawsUnacknowledged } from "../schemas/bylaws.schema";
import { homeAddress, parseTenantTab, tenantTabs } from "../schemas/tenant-tabs";
import { fetchTenantAnnexes, fetchTenantDocuments } from "../server/bylaws.service";
import { fetchInvitationPreview } from "../server/invitation-preview";
import { fetchTenantHome, fetchTenantLanguage, fetchTenantLease, fetchTenantLeases } from "../server/leases.service";
import { fetchTenantLedger } from "../server/ledger.service";
import { fetchMessageThread } from "../server/messages.service";
import { fetchTenantReceipts, fetchTenantStatements } from "../server/receipts.service";
import { fetchTenantNoticesToAnswer } from "../server/renewal-notices.service";
import { fetchRentSplit } from "../server/rent-split.service";
import { fetchTenantSchedule } from "../server/schedule.service";
import { fetchTenantSigning } from "../server/signing.service";
import { AcceptInvitationForm } from "./accept-invitation-form";
import { InvitationAttribution } from "./invitation-attribution";
import { LanguageChoice } from "./language-choice";
import { MessagesPanel } from "./messages-panel";
import { RentSplitPanel } from "./rent-split-panel";
import { TenantSchedule } from "./schedule-panel";
import { TenantAnnexes } from "./tenant-annexes";
import { TenantDocuments } from "./tenant-documents";
import { TenantHome } from "./tenant-home";
import { TenantLeaseCard } from "./tenant-lease-card";
import { TenantLedger } from "./tenant-ledger";
import { TenantNoticesToAnswer } from "./tenant-notices-to-answer";
import { TenantReceipts } from "./tenant-receipts";
import { TenantSigning } from "./tenant-signing";

/** A tenant's home is "Mes baux" (`homePath`), not the landlord's dashboard (UX audit PR-15). */
async function crumbs(title: string) {
  return [{ label: title }];
}

/** A section of the page: its content, or "could not be loaded" with "Réessayer" (UX audit PR-2). */
function part<T>(loaded: Loaded<T>, title: string, render: (value: T) => ReactNode): ReactNode {
  return loaded.ok ? render(loaded.value) : <SectionError title={title} />;
}

async function TenantLeaseActions() {
  const [t, tRecord] = await Promise.all([getTranslations("repairs"), getTranslations("leases.record")]);
  return (
    <>
      <Button variant="outline" asChild>
        <Link href="/tenant/repairs">{t("tenantTitle")}</Link>
      </Button>
      <Button variant="outline" asChild>
        <Link href="/tenant/record">{tRecord("open")}</Link>
      </Button>
      <RightsLink />
    </>
  );
}

/** The leases the signed-in person joined (FR-TEN-01). */
export async function TenantLeasesRoute({ all = false }: { all?: boolean } = {}) {
  const [t, tCommon, locale] = await Promise.all([getTranslations("leases"), getTranslations("common"), getLocale()]);
  const actions = await TenantLeaseActions();
  const header = (
    <PageHeader
      title={t("tenant.title")}
      description={t("tenant.description")}
      breadcrumbs={await crumbs(t("tenant.title"))}
      actions={actions}
    />
  );
  let leases: Awaited<ReturnType<typeof fetchTenantLeases>>;
  try {
    leases = await fetchTenantLeases(locale);
  } catch (error) {
    return (
      <>
        {header}
        <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>
      </>
    );
  }
  // One lease: open it at once (UX audit PR-7); "?all=1" keeps the list reachable from the lease's breadcrumb.
  const only = leases.length === 1 ? leases[0] : undefined;
  if (only && !all) redirect({ href: `/tenant/${only.leaseId}`, locale });
  const homes = await Promise.all(leases.map((lease) => settle(fetchTenantHome(lease.leaseId, locale))));
  const homesUnavailable = homes.some((home) => !home.ok);
  return (
    <>
      {header}
      {homesUnavailable ? <SectionError title={t("tenant.homeAddress")} /> : null}
      {leases.length === 0 ? (
        <EmptyState icon={HomeIcon} title={t("tenant.empty")} description={t("tenant.emptyHint")} />
      ) : (
        <ul className="grid gap-3">
          {leases.map((lease, index) => {
            const home = homes[index];
            return (
              <li key={lease.leaseId}>
                <Link
                  href={`/tenant/${lease.leaseId}` as `/${string}`}
                  className="hover:bg-muted grid gap-1 rounded-lg border p-4"
                >
                  <span className="font-medium">
                    {home?.ok ? homeAddress(home.value) : t("tenant.homeAddressUnavailable")}
                  </span>
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground text-sm">{t(`roles.${lease.role}`)}</span>
                    <Badge variant="outline">{t(`status.${lease.status}`)}</Badge>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** One joined lease: a tenant of a signed lease sees their share and who answers for the rent (BR-4). */
export async function TenantLeaseRoute({ id, tab }: { id: string; tab?: string | string[] }) {
  const [t, tCommon, locale] = await Promise.all([getTranslations("leases"), getTranslations("common"), getLocale()]);
  try {
    const lease = await fetchTenantLease(id, locale);
    const current = parseTenantTab(tab, lease.role);
    const actions = lease.role === "TENANT" || lease.role === "OCCUPANT" ? await TenantLeaseActions() : <RightsLink />;
    // The address appears in the shared header; every other request belongs to one tab only.
    const home = await settle(fetchTenantHome(id, locale));
    let tabContent: ReactNode;
    if (current === "home") {
      const [thread, notices, entryNotices, moveOut, ledger, toAnswer] = await Promise.all([
        settle(lease.role === "TENANT" ? fetchMessageThread(id, locale, true) : undefined),
        settle(fetchTenantNotices(locale)),
        settle(fetchEntryNotices(locale)),
        settle(lease.role === "GUARANTOR" ? undefined : fetchTenantMoveOut(id, locale)),
        settle(lease.role === "TENANT" ? fetchTenantLedger(id, locale) : undefined),
        settle(lease.role === "TENANT" ? fetchTenantNoticesToAnswer(id, locale) : undefined),
      ]);
      const [tHome, tEntries, tNotices, tMessages, tRenewal] = await Promise.all([
        getTranslations("leases.home"),
        getTranslations("showings.tenant"),
        getTranslations("notices"),
        getTranslations("leases.messages"),
        getTranslations("leases.tenantRenewalNotice"),
      ]);
      tabContent = (
        <>
          <section aria-label={t("tenant.todo")} className="grid gap-4 empty:hidden">
            {lease.role !== "OCCUPANT" && lease.status === "OUT_FOR_SIGNATURE" ? (
              <Callout tone="info" title={t("tenant.toSign.title")}>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  {t("tenant.toSign.text")}
                  <Link href={`/tenant/${id}?tab=lease` as `/${string}`} className="font-medium underline">
                    {t("tenant.toSign.open")}
                  </Link>
                </span>
              </Callout>
            ) : null}
            {part(toAnswer, tRenewal("toAnswer.title"), (value) =>
              value ? <TenantNoticesToAnswer leaseId={id} notices={value} /> : null,
            )}
            {moveOut?.ok && moveOut.value ? (
              <TenantMoveOutCard
                view={moveOut.value}
                leaseId={id}
                balance={
                  ledger?.ok && ledger.value
                    ? finalBalance(ledger.value.balanceCents, ledger.value.creditCents)
                    : undefined
                }
              />
            ) : null}
            {moveOut && !moveOut.ok ? <SectionError title={t("moveOut.sectionTitle")} /> : null}
            {part(entryNotices, tEntries("title"), (value) => (value ? <TenantEntryNotices notices={value} /> : null))}
            {part(notices, tNotices("title"), (value) => (value ? <TenantNotices notices={value} /> : null))}
          </section>
          {part(home, tHome("title"), (value) => (
            <TenantHome home={value} />
          ))}
          {part(thread, tMessages("title"), (value) =>
            value !== undefined ? (
              <div id="tenant-messages">
                <MessagesPanel leaseId={id} thread={value} tenant />
              </div>
            ) : null,
          )}
        </>
      );
    } else if (current === "lease") {
      const signable = lease.role !== "OCCUPANT" && lease.status === "OUT_FOR_SIGNATURE";
      const renewable =
        lease.role === "TENANT" && !lease.leftOn && ["SIGNED", "ACTIVE", "RECORDED"].includes(lease.status);
      const [language, signing, split, signingAnnexes, nonRenewal] = await Promise.all([
        settle(lease.role === "OCCUPANT" ? undefined : fetchTenantLanguage(id, locale)),
        settle(signable ? fetchTenantSigning(id, locale) : undefined),
        settle(lease.role === "TENANT" ? fetchRentSplit(id, locale, true) : undefined),
        settle(signable ? fetchTenantAnnexes(id, locale) : undefined),
        settle(renewable ? fetchTenantNonRenewal(id, locale) : undefined),
      ]);
      const bylawsPending = signingAnnexes.ok && bylawsUnacknowledged(signingAnnexes.value);
      const [tSplit, tNonRenewal] = await Promise.all([
        getTranslations("leases.split"),
        getTranslations("leases.nonRenewal"),
      ]);
      tabContent = (
        <>
          <TenantLeaseCard lease={lease} />
          {lease.status === "OUT_FOR_SIGNATURE"
            ? part(signing, t("signing.tenantTitle"), (value) =>
                value ? <TenantSigning view={value} bylawsPending={bylawsPending} /> : null,
              )
            : null}
          {part(language, t("choice.title"), (value) => (value ? <LanguageChoice leaseId={id} state={value} /> : null))}
          {part(split, tSplit("title"), (value) =>
            value !== undefined ? <RentSplitPanel leaseId={id} split={value} tenant /> : null,
          )}
          {part(nonRenewal, tNonRenewal("title"), (value) => (value ? <TenantNonRenewalCard view={value} /> : null))}
        </>
      );
    } else if (current === "payments") {
      const [ledger, schedule, receipts, statements, rent, paymentPlan, method] = await Promise.all([
        settle(lease.role === "OCCUPANT" ? undefined : fetchTenantLedger(id, locale)),
        settle(lease.role === "TENANT" ? fetchTenantSchedule(id, locale) : undefined),
        settle(lease.role === "TENANT" ? fetchTenantReceipts(id, locale) : undefined),
        settle(lease.role === "TENANT" ? fetchTenantStatements(id, locale) : undefined),
        settle(lease.role === "TENANT" ? fetchTenantRent(id, locale) : undefined),
        settle(lease.role === "TENANT" ? fetchTenantPaymentPlanProgress(id, locale) : undefined),
        settle(lease.role === "TENANT" ? fetchTenantPaymentMethod(id, locale) : undefined),
      ]);
      const [tRent, tMethods, tSchedule, tLedger, tReceipts] = await Promise.all([
        getTranslations("payments.rent"),
        getTranslations("payments.methods.tenant"),
        getTranslations("leases.schedule"),
        getTranslations("leases.ledger"),
        getTranslations("leases.receipts"),
      ]);
      let receiptPanel: ReactNode = null;
      if (!statements.ok || !receipts?.ok) {
        receiptPanel = <SectionError title={tReceipts("tenant.title")} />;
      } else if (statements.value && receipts.value) {
        receiptPanel = <TenantReceipts leaseId={id} receipts={receipts.value} statements={statements.value} />;
      }
      tabContent = (
        <>
          {part(rent, tRent("title"), (value) =>
            value ? <TenantRentCard rent={value} method={method?.ok ? method.value : null} /> : null,
          )}
          {part(paymentPlan, tRent("paymentPlan.title"), (value) =>
            value ? <TenantPaymentPlanCard plan={value} /> : null,
          )}
          {method && !method.ok ? <SectionError title={tMethods("title")} /> : null}
          {part(schedule, tSchedule("title"), (value) => (value ? <TenantSchedule schedule={value} /> : null))}
          {part(ledger, tLedger("tenant.title"), (value) => (value ? <TenantLedger view={value} /> : null))}
          {receiptPanel}
        </>
      );
    } else if (current === "documents") {
      const documents = await settle(fetchTenantDocuments(id, locale));
      tabContent = part(documents, t("documents.title"), (value) => <TenantDocuments leaseId={id} documents={value} />);
    } else {
      const annexes = await settle(fetchTenantAnnexes(id, locale));
      tabContent = part(annexes, t("annexes.tenantTitle"), (value) => <TenantAnnexes leaseId={id} annexes={value} />);
    }
    return (
      <>
        <PageHeader
          title={home.ok ? t("tenant.yourHome", { address: homeAddress(home.value) }) : t("one.title")}
          description={t(`status.${lease.status}`)}
          breadcrumbs={[{ label: t("tenant.title"), href: "/tenant?all=1" as const }, { label: t("one.title") }]}
          actions={actions}
        />
        <LinkTabs
          label={t("tenant.views")}
          current={current}
          tabs={tenantTabs(lease.role).map((key) => ({
            key,
            href: (key === "home" ? `/tenant/${id}` : `/tenant/${id}?tab=${key}`) as `/${string}`,
            label: t(`tenant.tabs.${key}`),
          }))}
        />
        {tabContent}
      </>
    );
  } catch (error) {
    return (
      <>
        <PageHeader title={t("tenant.title")} breadcrumbs={await crumbs(t("tenant.title"))} />
        <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>
      </>
    );
  }
}

/** The page behind an invitation link: the form that joins the lease. */
export async function InvitationRoute({ token }: { token: string }) {
  const [t, locale] = await Promise.all([getTranslations("leases"), getLocale()]);
  const heading = <PageHeader title={t("accept.title")} />;
  const preview = await fetchInvitationPreview(token, locale).catch((error: unknown) => {
    if (isApplicationError(error) && error.code === "resource.not_found") return undefined;
    return null;
  });
  if (!preview) {
    return (
      <>
        {heading}
        <Callout tone="warning">
          {t(preview === null ? "accept.previewUnavailable" : "refusals.invitationNotFound")}
        </Callout>
      </>
    );
  }
  const signedIn = await hasBffSession(locale);
  const login = preview.state === "USED" ? "/login" : `/login?returnTo=${encodeURIComponent(`/invitation/${token}`)}`;

  return (
    <>
      {heading}
      <InvitationAttribution landlordName={preview.landlordName} city={preview.city} />
      {preview.state === "EXPIRED" ? <Callout tone="warning">{t("refusals.invitationExpired")}</Callout> : null}
      {preview.state === "USED" ? <Callout tone="info">{t("refusals.invitationUsed")}</Callout> : null}
      {signedIn && preview.state !== "USED" ? (
        <AcceptInvitationForm token={token} expired={preview.state === "EXPIRED"} />
      ) : (
        <p className="flex flex-wrap gap-x-4 gap-y-2">
          <Link href={login}>{t("accept.signIn")}</Link>
          {preview.state === "USED" ? null : (
            <Link href={`/register?returnTo=${encodeURIComponent(`/invitation/${token}`)}`}>
              {t("accept.createAccount")}
            </Link>
          )}
        </p>
      )}
    </>
  );
}
