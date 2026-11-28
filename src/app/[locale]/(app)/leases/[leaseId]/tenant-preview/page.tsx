import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { TenantPreviewRoute } from "@/features/leases/components/tenant-preview-route";
import { getServerEnv } from "@/server/config/env";

type PageProps = {
  params: Promise<{ leaseId: string }>;
  searchParams: Promise<{ person?: string | string[] }>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("leases");
  return { title: t("preview.title") };
}

export default async function Page({ params, searchParams }: PageProps) {
  if (!getServerEnv().bffBaseUrl) notFound();
  const [{ leaseId }, { person }] = await Promise.all([params, searchParams]);
  if (typeof person !== "string") notFound();
  return <TenantPreviewRoute id={leaseId} personId={person} />;
}
