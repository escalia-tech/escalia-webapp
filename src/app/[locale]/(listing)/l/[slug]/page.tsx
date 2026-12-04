import { notFound } from "next/navigation";

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { PublicListingView } from "@/features/listings/components/public-listing";
import { fetchPublicListing } from "@/features/listings/server/listings.service";
import { PublicShowings } from "@/features/showings/components/public-showings";
import { fetchPublicSlots } from "@/features/showings/server/showings.service";
import { Link } from "@/i18n/navigation";
import { isApplicationError } from "@/lib/observability/errors/application-error";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function load(slug: string, english: boolean) {
  try {
    return await fetchPublicListing(slug, await getLocale(), english);
  } catch (error) {
    if (isApplicationError(error) && error.code === "resource.not_found") notFound();
    throw error;
  }
}

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Page({ params, searchParams }: PageProps) {
  const [{ slug }, query, t] = await Promise.all([params, searchParams, getTranslations("listings.public")]);
  const english = (Array.isArray(query.lang) ? query.lang[0] : query.lang) === "en";
  const listing = await load(slug, english);
  const slots = listing.available ? await fetchPublicSlots(slug, await getLocale()) : [];
  return (
    <>
      {listing.hasEnglish ? (
        <p className="mb-3 text-sm">
          <Link
            href={`/l/${slug}?lang=${listing.language === "en" ? "fr" : "en"}` as `/${string}`}
            className="underline"
          >
            {listing.language === "en" ? t("toFrench") : t("toEnglish")}
          </Link>
        </p>
      ) : null}
      <PublicListingView listing={listing} slug={slug} />
      <PublicShowings slug={slug} slots={slots} />
    </>
  );
}
