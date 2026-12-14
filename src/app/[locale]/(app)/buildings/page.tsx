import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { BuildingsRoute } from "@/features/portfolio/components/buildings-route";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("portfolio");
  return { title: t("list.title") };
}

export default async function BuildingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <BuildingsRoute rawQuery={await searchParams} />;
}
