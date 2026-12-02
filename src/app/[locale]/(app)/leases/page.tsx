import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { LeasesRoute } from "@/features/leases/components/leases-route";
import { getServerEnv } from "@/server/config/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("leases");
  return { title: t("title") };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Leases live in the platform core; the demo data has none.
  if (!getServerEnv().bffBaseUrl) notFound();
  return <LeasesRoute rawQuery={await searchParams} />;
}
