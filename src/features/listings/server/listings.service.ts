import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  isId,
  isSlug,
  type Listing,
  type ListingOutcome,
  listingListSchema,
  listingSchema,
  type PublicListing,
  parseListing,
  parsePhoto,
  publicListingSchema,
} from "../schemas/listings.schema";

/** The listing of a unit that is not closed, or null when it has none (BR-1) or cannot be read: a card of the unit. */
export async function fetchUnitListing(unitId: string, language: string): Promise<Listing | null | undefined> {
  try {
    const list = await fetchBffPage("listings.list", "/pages/listings", listingListSchema, { language });
    const open = list.items.find((one) => one.unitId === unitId && one.state !== "CLOSED");
    if (!open) return null;
    return await fetchBffPage("listings.one", `/pages/listings/${encodeURIComponent(open.id)}`, listingSchema, {
      language,
    });
  } catch {
    return undefined;
  }
}

/** What anyone with the link reads; a missing, draft or long-closed listing is a not-found error. */
export async function fetchPublicListing(slug: string, language: string, english: boolean): Promise<PublicListing> {
  return fetchBffPage(
    "listings.public",
    `/pages/public/listings/${isSlug(slug) ? slug : "invalid"}`,
    publicListingSchema,
    { language, query: { language: english ? "en" : "fr" } },
  );
}

function outcomeOf(result: Awaited<ReturnType<typeof postBffAction>>): ListingOutcome {
  return result.ok ? { status: "done" } : { status: "refused", message: result.message, code: result.code };
}

/** "Créer une annonce": a draft pre-filled from the unit. */
export async function createListing(unitId: string, language: string): Promise<ListingOutcome> {
  if (!isId(unitId)) return { status: "invalid", reason: "id" };
  return outcomeOf(await postBffAction("listings.create", `/actions/create-listing/${unitId}`, {}, language));
}

/** Saves the offer: the text, the rent, the date, the criteria. */
export async function updateListing(listingId: string, form: FormData, language: string): Promise<ListingOutcome> {
  if (!isId(listingId)) return { status: "invalid", reason: "id" };
  const draft = parseListing(form);
  if (!draft.ok) return { status: "invalid", reason: draft.reason };
  return outcomeOf(
    await postBffAction("listings.update", `/actions/update-listing/${listingId}`, draft.body, language),
  );
}

/** Sends a photo, with the description that people using a screen reader hear. */
export async function addPhoto(listingId: string, form: FormData, language: string): Promise<ListingOutcome> {
  if (!isId(listingId)) return { status: "invalid", reason: "id" };
  const photo = parsePhoto(form);
  if (!photo.ok) return { status: "invalid", reason: photo.reason };
  return outcomeOf(
    await postBffAction(
      "listings.photo",
      `/actions/add-listing-photo/${listingId}`,
      photo.body,
      language,
      undefined,
      60_000,
    ),
  );
}

export async function removePhoto(listingId: string, photoId: string, language: string): Promise<ListingOutcome> {
  if (!isId(listingId) || !isId(photoId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction("listings.photo.remove", `/actions/remove-listing-photo/${listingId}/${photoId}`, {}, language),
  );
}

export async function publishListing(
  listingId: string,
  warningsAcknowledged: boolean,
  language: string,
): Promise<ListingOutcome> {
  if (!isId(listingId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction(
      "listings.publish",
      `/actions/publish-listing/${listingId}`,
      { warningsAcknowledged },
      language,
    ),
  );
}

export async function pauseListing(listingId: string, language: string): Promise<ListingOutcome> {
  if (!isId(listingId)) return { status: "invalid", reason: "id" };
  return outcomeOf(await postBffAction("listings.pause", `/actions/pause-listing/${listingId}`, {}, language));
}

/** "Fermer l'annonce": the unit was rented, or the listing is withdrawn. */
export async function closeListing(listingId: string, rented: boolean, language: string): Promise<ListingOutcome> {
  if (!isId(listingId)) return { status: "invalid", reason: "id" };
  return outcomeOf(await postBffAction("listings.close", `/actions/close-listing/${listingId}`, { rented }, language));
}
