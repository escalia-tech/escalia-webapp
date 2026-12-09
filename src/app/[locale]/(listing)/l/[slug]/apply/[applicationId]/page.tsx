import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { ApplicantFileView } from "@/features/applications/components/applicant-file";
import { OpenApplication } from "@/features/applications/components/open-application";
import { isId, isSlug, isToken } from "@/features/applications/schemas/applications.schema";
import { fetchMyApplication } from "@/features/applications/server/applications.service";
import { Link } from "@/i18n/navigation";
import { hasBffSession } from "@/server/auth/bff-session";

type PageProps = {
  params: Promise<{ slug: string; applicationId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * "Mon dossier" (FR-APP-02 BR-11): no account. The link of the email carries the token once; it then lives in an
 * httpOnly cookie of this browser.
 */
export default async function Page({ params, searchParams }: PageProps) {
  const [{ slug, applicationId }, query] = await Promise.all([params, searchParams]);
  if (!isSlug(slug) || !isId(applicationId)) notFound();
  const token = Array.isArray(query.token) ? query.token[0] : query.token;
  if (token && isToken(token)) {
    const t = await getTranslations("applications.open");
    return (
      <article className="grid gap-4">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <OpenApplication slug={slug} applicationId={applicationId} token={token} />
      </article>
    );
  }
  const locale = await getLocale();
  const file = await fetchMyApplication(applicationId, locale);
  if (!file) {
    const t = await getTranslations("applications.open");
    return (
      <article className="grid gap-3">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-sm">{t("missing")}</p>
        <Link href={`/l/${slug}` as `/${string}`} className="underline">
          {t("back")}
        </Link>
      </article>
    );
  }
  // FR-TEN-05 BR-6: "Joindre mon historique Escalia" needs the applicant's own account in this browser.
  const back = `/l/${slug}/apply/${applicationId}`;
  const account = {
    signedIn: await hasBffSession(locale),
    loginHref: `/login?returnTo=${encodeURIComponent(back)}` as const,
  };
  return <ApplicantFileView initial={file} account={account} />;
}
