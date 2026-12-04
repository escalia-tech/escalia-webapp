import "server-only";

import { fetchBffPage } from "@/server/bff-pages/client";

import { type AnonymizedTotals, anonymizedTotalsSchema } from "../schemas/anonymized-totals.schema";

/** The yearly totals of a building's anonymized leases; null when they cannot be read, so the leases still show. */
export async function fetchAnonymizedTotals(buildingId: string, language: string): Promise<AnonymizedTotals | null> {
  try {
    return await fetchBffPage(
      "building.anonymizedTotals",
      `/pages/buildings/${encodeURIComponent(buildingId)}/anonymized-totals`,
      anonymizedTotalsSchema,
      { language },
    );
  } catch {
    return null;
  }
}
