import { FileText } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { PageHeader } from "@/components/layout/page-header";
import { navAudience } from "@/config/navigation";
import { DocumentsHub } from "@/features/portfolio/components/documents-hub";
import { MyDocumentsHub } from "@/features/portfolio/components/my-documents-hub";
import { parseDocumentHubQuery } from "@/features/portfolio/schemas/documents.schema";
import { fetchDocumentHub, fetchMyDocuments } from "@/features/portfolio/server/documents.service";
import { fetchShellRoles } from "@/server/auth/shell";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("documents");
  return { title: t("hub.title") };
}

export default async function DocumentsPage({ searchParams }: Props) {
  const [raw, locale, t] = await Promise.all([searchParams, getLocale(), getTranslations("documents")]);
  const query = parseDocumentHubQuery(raw);
  const audience = navAudience(await fetchShellRoles(locale));
  if (audience.party && !audience.landlord) {
    try {
      const page = await fetchMyDocuments(query, locale);
      return (
        <>
          <PageHeader title={t("tenantHub.title")} description={t("tenantHub.description")} />
          <MyDocumentsHub page={page} query={query} />
        </>
      );
    } catch (error) {
      redirectIfUnauthenticated(error, locale, "/documents");
      return (
        <>
          <PageHeader title={t("tenantHub.title")} description={t("tenantHub.description")} />
          <ErrorState title={t("hub.errorTitle")} description={t("hub.errorDescription")} variant="blocking" />
        </>
      );
    }
  }
  let page: Awaited<ReturnType<typeof fetchDocumentHub>>;
  try {
    page = await fetchDocumentHub(query, locale);
  } catch (error) {
    redirectIfUnauthenticated(error, locale, "/documents");
    return (
      <>
        <PageHeader title={t("hub.title")} description={t("hub.description")} />
        <ErrorState title={t("hub.errorTitle")} description={t("hub.errorDescription")} variant="blocking" />
      </>
    );
  }

  return (
    <>
      <PageHeader title={t("hub.title")} description={t("hub.description")} />
      {page.total === 0 && !query.q && !query.category && !query.subjectType ? (
        <EmptyState icon={FileText} title={t("hub.emptyTitle")} description={t("hub.emptyDescription")} />
      ) : (
        <DocumentsHub page={page} query={query} />
      )}
    </>
  );
}
