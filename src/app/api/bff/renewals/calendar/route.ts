import { fetchRenewalsIcs } from "@/features/leases/server/renewals.ics";

/** FR-REN-01 AC-6: the renewal deadlines of the landlord's organization as an .ics file. */
export async function GET(): Promise<Response> {
  return fetchRenewalsIcs();
}
