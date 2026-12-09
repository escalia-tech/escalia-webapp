import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { RentalRecordRoute } from "@/features/rental-record/components/rental-record-route";
import { parsePeriod } from "@/features/rental-record/schemas/rental-record.schema";
import { getServerEnv } from "@/server/config/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("leases.record");
  return { title: t("title") };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!getServerEnv().bffBaseUrl) notFound();
  return <RentalRecordRoute period={parsePeriod((await searchParams).period)} />;
}
