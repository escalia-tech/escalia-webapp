import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { BuildingRoute } from "@/features/portfolio/components/buildings-route";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("portfolio");
  return { title: t("list.title") };
}

export default async function BuildingDetailPage({ params, searchParams }: PageProps) {
  const [{ id }, rawSearch] = await Promise.all([params, searchParams]);
  const tab = Array.isArray(rawSearch.tab) ? rawSearch.tab[0] : rawSearch.tab;
  return <BuildingRoute id={id} tab={tab} />;
}
