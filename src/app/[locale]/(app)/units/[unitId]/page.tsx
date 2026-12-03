import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { UnitRoute } from "@/features/portfolio/components/buildings-route";
import { getServerEnv } from "@/server/config/env";

type PageProps = {
  params: Promise<{ unitId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("portfolio");
  return { title: t("unit.tabAttributes") };
}

export default async function UnitPage({ params, searchParams }: PageProps) {
  // Unit attributes live in the platform core; the demo data has no units.
  if (!getServerEnv().bffBaseUrl) notFound();
  const [{ unitId }, raw] = await Promise.all([params, searchParams]);
  const tab = Array.isArray(raw.tab) ? raw.tab[0] : raw.tab;
  return <UnitRoute id={unitId} tab={tab} />;
}
