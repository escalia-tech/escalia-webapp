import type { ReactNode } from "react";

import { notFound } from "next/navigation";

import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { SectionError } from "@/components/feedback/section-error";
import { PageHeader } from "@/components/layout/page-header";
import { ArrearsPreparation } from "@/features/arrears/components/arrears-preparation";
import { ArrearsWorkflow } from "@/features/arrears/components/arrears-workflow";
import { canRequestArrearsSignature, ID } from "@/features/arrears/schemas/arrears.schema";
import { fetchArrearsEscalation, fetchArrearsPreparation } from "@/features/arrears/server/arrears.service";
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
  const [workflow, preparation] = await Promise.allSettled([
    fetchArrearsEscalation(caseId, locale),
    fetchArrearsPreparation(caseId, locale),
  ]);
  for (const result of [workflow, preparation]) {
    if (result.status === "rejected") {
      redirectIfUnauthenticated(result.reason, locale, `/payments/arrears/${caseId}?kind=${kind}`);
      if (isApplicationError(result.reason) && result.reason.status === 404) notFound();
    }
  }
  const current = workflow.status === "fulfilled" ? workflow.value : null;
  const selected = kind === "plan" ? current?.paymentPlan : current?.formalDemand;
  const other = kind === "plan" ? current?.formalDemand : current?.paymentPlan;
  const canStart =
    current !== null &&
    (canRequestArrearsSignature(selected?.status) || selected?.paymentPlanProgress?.status === "BROKEN") &&
    (canRequestArrearsSignature(other?.status) || other?.paymentPlanProgress?.status === "BROKEN");
  let content: ReactNode = <SectionError title={t(kind)} />;
  if (preparation.status === "fulfilled") {
    content = canStart ? <ArrearsPreparation preparation={preparation.value} kind={kind} canStart /> : null;
  } else if (isApplicationError(preparation.reason) && preparation.reason.status === 422) {
    content = selected ? null : <Callout tone="info">{t("ineligible")}</Callout>;
  }
  return (
    <div className="grid gap-4">
      <PageHeader
        title={t(kind)}
        description={selected ? undefined : t("draft")}
        actions={
          <Link href="/dashboard#today-arrears" className="text-sm underline">
            {t("back")}
          </Link>
        }
      />
      {workflow.status === "rejected" ? <SectionError title={t(kind)} /> : null}
      {current && selected ? (
        <ArrearsWorkflow caseId={caseId} kind={kind} workflow={current} document={selected} />
      ) : null}
      {content}
    </div>
  );
}
