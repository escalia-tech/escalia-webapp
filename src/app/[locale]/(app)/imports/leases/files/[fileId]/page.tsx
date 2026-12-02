import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { LeaseFileRoute } from "@/features/imports/components/lease-batches-route";
import { getServerEnv } from "@/server/config/env";

type PageProps = { params: Promise<{ fileId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("imports.leases");
  return { title: t("title") };
}

export default async function LeaseFilePage({ params }: PageProps) {
  if (!getServerEnv().bffBaseUrl) notFound();
  const { fileId } = await params;
  return <LeaseFileRoute id={fileId} />;
}
