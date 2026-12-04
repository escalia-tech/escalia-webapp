import { getLocale } from "next-intl/server";

import { fetchBoard } from "../server/showings.service";
import { ShowingsCard } from "./showings-card";

/** The showings card of a unit's open listing; it is not shown while the unit has no listing or it is closed. */
export async function UnitShowings({ listingId }: { listingId: string }) {
  return <ShowingsCard listingId={listingId} board={await fetchBoard(listingId, await getLocale())} />;
}
