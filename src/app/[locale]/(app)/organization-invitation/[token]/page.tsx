import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/layout/page-header";
import { AcceptCoOwnerInvitation } from "@/features/organization/components/accept-co-owner-invitation";
import { getServerEnv } from "@/server/config/env";

type PageProps = { params: Promise<{ token: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("organization.accept");
  // The link carries a secret: it must not be indexed or sent on as a referrer.
  return { title: t("title"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/** FR-PORT-01 BR-15: the page the co-owner invitation email links to (sign-in first, then "Rejoindre"). */
export default async function Page({ params }: PageProps) {
  if (!getServerEnv().bffBaseUrl) notFound();
  const [{ token }, t] = await Promise.all([params, getTranslations("organization.accept")]);
  return (
    <>
      <PageHeader title={t("title")} />
      <AcceptCoOwnerInvitation token={token} />
    </>
  );
}
