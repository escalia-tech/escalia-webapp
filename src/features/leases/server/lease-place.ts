import "server-only";

import { cache } from "react";

import { fetchUnit } from "@/features/portfolio/server/unit.service";

import type { Lease } from "../schemas/leases.schema";
import { fetchLease } from "./leases.service";

/**
 * The lease and where it is ("4B, 1234 rue Fleury"), read once per request for both the page and its `<title>`
 * (UX audit PR-6). The place is left out when the unit cannot be read; the lease page still opens.
 */
export const fetchLeaseWithPlace = cache(
  async (id: string, language: string): Promise<{ lease: Lease; place: string | undefined }> => {
    const lease = await fetchLease(id, language);
    const unit = await fetchUnit(lease.unitId, language).catch(() => undefined);
    return { lease, place: unit ? `${unit.label}, ${unit.buildingName}` : undefined };
  },
);
