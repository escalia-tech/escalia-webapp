import { getLocale } from "next-intl/server";

import { UnitApplications } from "@/features/applications/components/unit-applications";
import { UnitShowings } from "@/features/showings/components/unit-showings";

import { fetchUnitListing } from "../server/listings.service";
import { ListingCard } from "./listing-card";

/** The listing card of a unit; a failure shows a message and leaves the rest of the page. */
export async function UnitListing({ unitId }: { unitId: string }) {
  const listing = await fetchUnitListing(unitId, await getLocale());
  return (
    <>
      <ListingCard unitId={unitId} listing={listing} />
      {listing && listing.state !== "CLOSED" ? <UnitShowings listingId={listing.id} /> : null}
      {listing && listing.state !== "DRAFT" ? <UnitApplications listingId={listing.id} /> : null}
    </>
  );
}
