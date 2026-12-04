import { getFormatter, getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";

import type { PublicListing } from "../schemas/listings.schema";

/** FR-APP-01 section 7: the public page, mobile first: photos, rent, availability, what is included, the criteria. */
export async function PublicListingView({ listing, slug }: { listing: PublicListing; slug: string }) {
  const [t, format] = await Promise.all([getTranslations("listings.public"), getFormatter()]);
  const facts = listing.facts;
  return (
    <article className="grid gap-5">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold">{listing.title}</h1>
        <p className="text-muted-foreground text-sm">
          {facts.street}, {facts.city}
        </p>
      </header>
      {listing.available ? null : (
        <p role="status" className="bg-muted rounded-md p-3 text-sm font-medium">
          {t("unavailable")}
        </p>
      )}
      {listing.photos.length > 0 ? (
        <ul className="flex snap-x gap-2 overflow-x-auto" aria-label={t("photos")}>
          {listing.photos.map((photo) => (
            <li key={photo.position} className="shrink-0 snap-start">
              {/* biome-ignore lint/performance/noImgElement: a photo served by the same origin, already sized */}
              <img
                src={`/api/bff/listings/photo?slug=${slug}&position=${photo.position}`}
                alt={photo.alt}
                loading={photo.position === 1 ? "eager" : "lazy"}
                className="h-56 max-w-[85vw] rounded-md object-cover sm:h-72"
              />
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-xl font-semibold tabular-nums">
        {t("rent", { amount: format.number(listing.rentCents / 100, { style: "currency", currency: "CAD" }) })}
      </p>
      <p className="text-sm">
        {t("availableOn", {
          date: format.dateTime(new Date(`${listing.availableOn}T12:00:00`), { dateStyle: "long" }),
        })}
      </p>
      {facts.included.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label={t("included")}>
          {facts.included.map((one) => (
            <li key={one}>
              <Badge variant="outline">{t(`facts.${one}` as never)}</Badge>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-sm whitespace-pre-wrap">{listing.description}</p>
      {listing.criteria.length > 0 ? (
        <section className="rounded-md border p-3">
          <h2 className="text-sm font-medium">{t("criteria")}</h2>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {listing.criteria.map((one) => (
              <li key={one}>{t(`criteriaList.${one}`)}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="text-muted-foreground text-xs">{t("noFee")}</p>
    </article>
  );
}
