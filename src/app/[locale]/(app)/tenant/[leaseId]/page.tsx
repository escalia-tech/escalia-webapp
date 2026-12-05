import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { TenantLeaseRoute } from "@/features/leases/components/tenant-route";
import { getServerEnv } from "@/server/config/env";

type PageProps = {
  params: Promise<{ leaseId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("leases");
  return { title: t("one.title") };
}

export default async function Page({ params, searchParams }: PageProps) {
  if (!getServerEnv().bffBaseUrl) notFound();
  const [{ leaseId }, query] = await Promise.all([params, searchParams]);
  return <TenantLeaseRoute id={leaseId} tab={query.tab} />;
}
