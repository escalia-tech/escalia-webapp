import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { PageHeader } from "@/components/layout/page-header";
import { ID } from "@/features/arrears/schemas/arrears.schema";
import { TenantRenewalNotice } from "@/features/leases/components/tenant-renewal-notice";
import { fetchTenantNotice } from "@/features/leases/server/renewal-notices.service";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState } from "@/server/bff-pages/failure";
import { getServerEnv } from "@/server/config/env";

type PageProps = { params: Promise<{ leaseId: string; noticeId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("leases.tenantRenewalNotice");
  return { title: t("pageTitle") };
}

/** FR-REN-04: the link in the tenant's email and notification. Opening the page alone does not confirm receipt. */
export default async function TenantRenewalNoticePage({ params }: PageProps) {
  if (!getServerEnv().bffBaseUrl) notFound();
  const { leaseId, noticeId } = await params;
  if (!ID.test(leaseId) || !ID.test(noticeId)) notFound();
  const [t, tCommon, locale] = await Promise.all([
    getTranslations("leases.tenantRenewalNotice"),
    getTranslations("common"),
    getLocale(),
  ]);
  const header = (
    <PageHeader
      title={t("pageTitle")}
      breadcrumbs={[{ label: t("back"), href: `/tenant/${leaseId}` as `/${string}` }, { label: t("pageTitle") }]}
    />
  );
  try {
    const notice = await fetchTenantNotice(leaseId, noticeId, false, locale);
    return (
      <div className="grid gap-6">
        {header}
        <TenantRenewalNotice notice={notice} />
      </div>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, `/tenant/${leaseId}/notices/${noticeId}`);
    return (
      <div className="grid gap-6">
        {header}
        <Callout tone="warning">{tCommon(`states.${failureState(error)}`)}</Callout>
      </div>
    );
  }
}
