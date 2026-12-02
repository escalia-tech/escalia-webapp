import "server-only";

import { fetchBffPage } from "@/server/bff-pages/client";

import { type RentSchedule, rentScheduleSchema } from "../schemas/schedule.schema";

/**
 * The rent schedule is a side panel of the lease: when it cannot be read the rest of the page still shows, and the
 * panel says so (null).
 */
async function quietly(read: Promise<RentSchedule>): Promise<RentSchedule | null> {
  try {
    return await read;
  } catch {
    return null;
  }
}

/** The landlord's "Échéancier" of a lease (FR-LEDG-02 section 7). */
export function fetchLeaseSchedule(leaseId: string, language: string): Promise<RentSchedule | null> {
  return quietly(
    fetchBffPage("lease.schedule", `/pages/leases/${encodeURIComponent(leaseId)}/schedule`, rentScheduleSchema, {
      language,
    }),
  );
}

/** What a tenant has to pay next on a lease they joined. */
export function fetchTenantSchedule(leaseId: string, language: string): Promise<RentSchedule | null> {
  return quietly(
    fetchBffPage(
      "tenant.schedule",
      `/pages/tenant/leases/${encodeURIComponent(leaseId)}/schedule`,
      rentScheduleSchema,
      { language },
    ),
  );
}
