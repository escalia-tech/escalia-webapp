import { Suspense } from "react";

import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { TenantLeasesRoute } from "@/features/leases/components/tenant-route";
import { UnreadMessagesCard } from "@/features/leases/components/unread-messages-card";
import { getServerEnv } from "@/server/config/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("leases");
  return { title: t("tenant.title") };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!getServerEnv().bffBaseUrl) notFound();
  const { all } = await searchParams;
  return (
    <>
      <Suspense>
        <UnreadMessagesCard tenant />
      </Suspense>
      <TenantLeasesRoute all={all === "1"} />
    </>
  );
}
