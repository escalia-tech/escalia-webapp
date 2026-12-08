import { notFound } from "next/navigation";

import { getTranslations } from "next-intl/server";

import { RepairListRoute } from "@/features/repairs/components/repair-routes";
import { parseRepairPage } from "@/features/repairs/schemas/repairs.schema";
import { getServerEnv } from "@/server/config/env";

export async function generateMetadata() {
  const t = await getTranslations("repairs");
  return { title: t("tenantTitle") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  if (!getServerEnv().bffBaseUrl) notFound();
  return <RepairListRoute view="tenant" page={parseRepairPage((await searchParams).page)} />;
}
