import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { UnitRoute } from "@/features/portfolio/components/buildings-route";
import { fetchUnit } from "@/features/portfolio/server/unit.service";
import { getServerEnv } from "@/server/config/env";

type PageProps = {
  params: Promise<{ unitId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const t = await getTranslations("portfolio");
  const { unitId } = await params;
  if (!getServerEnv().bffBaseUrl) return { title: t("unit.tabAttributes") };
  try {
    const locale = await getLocale();
    const unit = await fetchUnit(unitId, locale);
    return { title: t("unit.title", { label: unit.label }) };
  } catch {
    return { title: t("unit.tabAttributes") };
  }
}

export default async function UnitPage({ params, searchParams }: PageProps) {
  // Unit attributes live in the platform core; the demo data has no units.
  if (!getServerEnv().bffBaseUrl) notFound();
  const [{ unitId }, raw] = await Promise.all([params, searchParams]);
  const tab = Array.isArray(raw.tab) ? raw.tab[0] : raw.tab;
  return <UnitRoute id={unitId} tab={tab} />;
}
