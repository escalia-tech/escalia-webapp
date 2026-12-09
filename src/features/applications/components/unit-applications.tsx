import { getLocale } from "next-intl/server";

import { fetchApplications } from "../server/applications.service";
import { ApplicationsCard } from "./applications-card";

/** The applications section of a unit's listing (FR-APP-02 section 6), beside the showings; no menu of its own. */
export async function UnitApplications({ listingId }: { listingId: string }) {
  const list = await fetchApplications(listingId, await getLocale());
  return list ? <ApplicationsCard list={list} /> : null;
}
