import { notFound } from "next/navigation";

import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { SectionError } from "@/components/feedback/section-error";
import { PageHeader } from "@/components/layout/page-header";
import { ArrearsPreparation } from "@/features/arrears/components/arrears-preparation";
import { ID } from "@/features/arrears/schemas/arrears.schema";
import { fetchArrearsPreparation } from "@/features/arrears/server/arrears.service";
import { Link } from "@/i18n/navigation";
import { isApplicationError } from "@/lib/observability/errors/application-error";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";

export default async function PreparationPage({
  params,
  searchParams,
}: {
  params: Promise<{ caseId: string }>;
  searchParams: Promise<{ kind?: string | string[] }>;
}) {
  const [{ caseId }, { kind }] = await Promise.all([params, searchParams]);
  if (!ID.test(caseId) || (kind !== "plan" && kind !== "demand")) notFound();
  const [locale, t] = await Promise.all([getLocale(), getTranslations("payments.arrears.preparation")]);
  let content = <SectionError title={t(kind)} />;
  try {
    content = <ArrearsPreparation preparation={await fetchArrearsPreparation(caseId, locale)} kind={kind} />;
  } catch (error) {
    redirectIfUnauthenticated(error, locale, `/payments/arrears/${caseId}?kind=${kind}`);
    if (isApplicationError(error) && error.status === 404) notFound();
    if (isApplicationError(error) && error.status === 422) content = <Callout tone="info">{t("ineligible")}</Callout>;
  }
  return (
    <div className="grid gap-4">
      <PageHeader
        title={t(kind)}
        description={t("draft")}
        actions={
          <Link href="/dashboard#today-arrears" className="text-sm underline">
            {t("back")}
          </Link>
        }
      />
      {content}
    </div>
  );
}
