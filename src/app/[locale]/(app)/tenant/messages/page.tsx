import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { PageHeader } from "@/components/layout/page-header";
import { InboxFilters } from "@/features/leases/components/inbox-filters";
import { MessagesInbox } from "@/features/leases/components/messages-inbox";
import type { Inbox } from "@/features/leases/schemas/inbox.schema";
import { fetchInbox } from "@/features/leases/server/inbox.service";
import { fetchTenantLeases } from "@/features/leases/server/leases.service";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState } from "@/server/bff-pages/failure";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messages.inbox");
  return { title: t("tenantTitle") };
}

export default async function TenantMessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [t, tCommon, locale] = await Promise.all([
    getTranslations("messages.inbox"),
    getTranslations("common"),
    getLocale(),
  ]);
  const params = await searchParams;
  const query = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const unread = query(params.unread) === "true";
  const leaseId = query(params.leaseId) ?? "";
  const requestedPage = Number(query(params.page) ?? "1");
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 10_000) : 1;
  let inbox: Inbox;
  try {
    inbox = await fetchInbox(true, locale, {
      unread: unread || undefined,
      leaseId: leaseId || undefined,
      page,
      pageSize: 25,
    });
  } catch (error) {
    redirectIfUnauthenticated(error, locale, "/tenant/messages");
    return (
      <>
        <PageHeader title={t("tenantTitle")} />
        <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>
      </>
    );
  }
  const leases = await fetchTenantLeases(locale).catch(() => []);
  return (
    <>
      <PageHeader title={t("tenantTitle")} description={t("tenantDescription")} />
      <InboxFilters
        tenant
        unread={unread}
        selectedScope={leaseId}
        selectedType=""
        scopeOptions={[
          { value: "", label: t("filters.allLeases") },
          ...leases.map((lease) => ({
            value: lease.leaseId,
            label: t("filters.leaseOption", { unit: lease.unitId.slice(0, 8) }),
          })),
        ]}
        labels={{
          unread: t("filters.unread"),
          scope: t("filters.lease"),
          scopePlaceholder: t("filters.chooseLease"),
          search: t("filters.search"),
          none: t("filters.noMatches"),
          type: t("filters.type"),
          typePlaceholder: t("filters.allTypes"),
          lease: t("filters.lease"),
          building: t("filters.building"),
          all: t("filters.allTypes"),
          repair: t("filters.repair"),
          arrears: t("filters.arrears"),
          general: t("filters.general"),
          apply: t("filters.apply"),
        }}
      />
      <MessagesInbox
        items={inbox.items}
        pageInfo={inbox.pageInfo}
        tenant
        locale={locale}
        emptyText={t("tenantEmpty")}
        filters={{ unread, leaseId }}
        labels={{
          conversation: t("table.conversation"),
          latest: t("table.latest"),
          unread: t("table.unread"),
          readOnly: t("table.readOnly"),
          open: t("table.open"),
          types: {
            LEASE: t("types.LEASE"),
            REPAIR: t("types.REPAIR"),
            ARREARS: t("types.ARREARS"),
            GENERAL: t("types.GENERAL"),
          },
          previous: t("pagination.previous"),
          next: t("pagination.next"),
          pageOf: t("pagination.pageOf", { page: "{page}", pages: "{pages}" }),
        }}
      />
    </>
  );
}
