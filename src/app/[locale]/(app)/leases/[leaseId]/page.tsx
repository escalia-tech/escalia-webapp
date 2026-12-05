import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { LeaseRoute } from "@/features/leases/components/leases-route";
import { fetchLeaseWithPlace } from "@/features/leases/server/lease-place";
import { getServerEnv } from "@/server/config/env";

type PageProps = { params: Promise<{ leaseId: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const [t, locale, { leaseId }] = await Promise.all([getTranslations("leases"), getLocale(), params]);
  if (!getServerEnv().bffBaseUrl) return { title: t("one.title") };
  const place = await fetchLeaseWithPlace(leaseId, locale).then(
    (found) => found.place,
    () => undefined,
  );
  return { title: place ? t("pageTitle", { place }) : t("one.title") };
}

export default async function LeasePage({ params }: PageProps) {
  if (!getServerEnv().bffBaseUrl) notFound();
  const { leaseId } = await params;
  return <LeaseRoute id={leaseId} />;
}
