import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { PageHeader } from "@/components/layout/page-header";
import { InboxFilters } from "@/features/leases/components/inbox-filters";
import { MessagesInbox } from "@/features/leases/components/messages-inbox";
import type { Inbox } from "@/features/leases/schemas/inbox.schema";
import { fetchInbox } from "@/features/leases/server/inbox.service";
import { fetchAllBuildings } from "@/features/portfolio/server/portfolio.service";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState } from "@/server/bff-pages/failure";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messages.inbox");
  return { title: t("landlordTitle") };
}

export default async function MessagesPage({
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
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const unread = one(params.unread) === "true";
  const buildingId = one(params.buildingId) ?? "";
  const requestedType = one(params.type) ?? "";
  const type = ["LEASE", "REPAIR", "ARREARS", "GENERAL"].includes(requestedType) ? requestedType : "";
  const requestedPage = Number(one(params.page) ?? "1");
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 10_000) : 1;
  let inbox: Inbox;
  try {
    inbox = await fetchInbox(false, locale, {
      unread: unread || undefined,
      buildingId: buildingId || undefined,
      type: type || undefined,
      page,
      pageSize: 25,
    });
  } catch (error) {
    redirectIfUnauthenticated(error, locale, "/messages");
    return (
      <>
        <PageHeader title={t("landlordTitle")} />
        <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>
      </>
    );
  }
  const buildings = await fetchAllBuildings(locale).catch(() => []);
  return (
    <>
      <PageHeader title={t("landlordTitle")} description={t("landlordDescription")} />
      <InboxFilters
        tenant={false}
        unread={unread}
        selectedScope={buildingId}
        selectedType={type}
        scopeOptions={[
          { value: "", label: t("filters.allBuildings") },
          ...buildings.map((building) => ({ value: building.id, label: building.displayName })),
        ]}
        labels={{
          unread: t("filters.unread"),
          scope: t("filters.building"),
          scopePlaceholder: t("filters.chooseBuilding"),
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
        tenant={false}
        locale={locale}
        emptyText={t("landlordEmpty")}
        filters={{ unread, buildingId, type }}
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
