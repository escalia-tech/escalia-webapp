import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { PageHeader } from "@/components/layout/page-header";
import { failureState } from "@/server/bff-pages/failure";

import { fetchBylaws, fetchBylawsTemplate } from "../server/bylaws.service";
import { BylawsEditor, BylawsVersions } from "./bylaws-editor";

/** The editor and the versions of a building's by-laws; used by the "Règlement" tab and the by-laws page. */
export async function BylawsPanel({ buildingId }: { buildingId: string }) {
  const [tPortfolio, locale] = await Promise.all([getTranslations("portfolio"), getLocale()]);
  try {
    const [fetched, template] = await Promise.all([
      fetchBylaws(buildingId, locale),
      fetchBylawsTemplate(buildingId, locale),
    ]);
    const versions = fetched.toSorted((a, b) => b.version - a.version);
    return (
      <div className="grid gap-5 lg:grid-cols-2">
        <BylawsEditor buildingId={buildingId} current={versions.find((one) => one.active)} template={template} />
        <BylawsVersions buildingId={buildingId} versions={versions} />
      </div>
    );
  } catch (error) {
    return <Callout tone="warning">{tPortfolio(`states.${failureState(error)}`)}</Callout>;
  }
}

/** The by-laws of a building: the text in force, its versions, and the way to save a new one (FR-LEASE-03). */
export async function BylawsRoute({ buildingId }: { buildingId: string }) {
  const [t, tNav] = await Promise.all([getTranslations("leases"), getTranslations("shell.nav.items")]);
  const breadcrumbs = [{ label: tNav("dashboard"), href: "/dashboard" as const }, { label: t("bylaws.title") }];
  return (
    <>
      <PageHeader title={t("bylaws.title")} description={t("bylaws.description")} breadcrumbs={breadcrumbs} />
      <BylawsPanel buildingId={buildingId} />
    </>
  );
}
