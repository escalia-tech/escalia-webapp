import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { PageHeader } from "@/components/layout/page-header";
import { VacantUnitsView } from "@/features/dashboard/components/vacant-units-view";
import type { DashboardPage } from "@/features/dashboard/schemas/dashboard.schema";
import { fetchDashboard } from "@/features/dashboard/server/dashboard.service";
import { CreateOrganizationCard } from "@/features/organization/components/create-organization-card";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState, isMissingOrganization } from "@/server/bff-pages/failure";
import { getServerEnv } from "@/server/config/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard.vacancies");
  return { title: t("title") };
}

export default async function VacanciesPage() {
  const [t, tCommon, locale] = await Promise.all([
    getTranslations("dashboard.vacancies"),
    getTranslations("common"),
    getLocale(),
  ]);
  if (!getServerEnv().bffBaseUrl)
    return (
      <>
        <PageHeader title={t("title")} />
        <Callout tone="warning">{t("unavailable")}</Callout>
      </>
    );
  let page: DashboardPage;
  try {
    page = await fetchDashboard(locale);
  } catch (error) {
    redirectIfUnauthenticated(error, locale, "/vacancies");
    return (
      <>
        <PageHeader title={t("title")} breadcrumbs={[{ label: t("title") }]} />
        {isMissingOrganization(error) ? (
          <CreateOrganizationCard />
        ) : (
          <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>
        )}
      </>
    );
  }
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} breadcrumbs={[{ label: t("title") }]} />
      <VacantUnitsView units={page.vacantUnits} />
    </>
  );
}
