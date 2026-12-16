import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { BuildingRoute } from "@/features/portfolio/components/buildings-route";
import { fetchBuilding } from "@/features/portfolio/server/portfolio.service";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const t = await getTranslations("portfolio");
  try {
    const [{ id }, locale] = await Promise.all([params, getLocale()]);
    const building = await fetchBuilding(id, locale);
    return { title: building.displayName };
  } catch {
    return { title: t("list.title") };
  }
}

export default async function BuildingDetailPage({ params, searchParams }: PageProps) {
  const [{ id }, rawSearch] = await Promise.all([params, searchParams]);
  const tab = Array.isArray(rawSearch.tab) ? rawSearch.tab[0] : rawSearch.tab;
  return <BuildingRoute id={id} tab={tab} />;
}
