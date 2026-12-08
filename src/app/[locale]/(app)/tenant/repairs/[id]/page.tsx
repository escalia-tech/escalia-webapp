import { notFound } from "next/navigation";

import { getTranslations } from "next-intl/server";

import { RepairDetailRoute } from "@/features/repairs/components/repair-routes";
import { getServerEnv } from "@/server/config/env";

export async function generateMetadata() {
  const t = await getTranslations("repairs");
  return { title: t("tenantTitle") };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (!getServerEnv().bffBaseUrl) notFound();
  return <RepairDetailRoute view="tenant" id={(await params).id} />;
}
