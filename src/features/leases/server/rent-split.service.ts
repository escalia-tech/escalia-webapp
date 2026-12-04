import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import { parseProposal, type RentSplit, rentSplitSchema, type SplitOutcome } from "../schemas/rent-split.schema";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The split is a panel of the lease: when it cannot be read the rest of the page still shows (null). */
export async function fetchRentSplit(leaseId: string, language: string, tenant = false): Promise<RentSplit | null> {
  const path = `/pages/${tenant ? "tenant/" : ""}leases/${encodeURIComponent(leaseId)}/rent-split`;
  try {
    return await fetchBffPage(
      tenant ? "tenant.rentSplit" : "lease.rentSplit",
      path as `/pages/${string}`,
      rentSplitSchema,
      {
        language,
      },
    );
  } catch {
    return null;
  }
}

function outcomeOf(result: Awaited<ReturnType<typeof postBffAction>>): SplitOutcome {
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}

/** "Proposer": a new split from a later day; it takes effect once every tenant accepted (FR-LEDG-05 BR-1, BR-7). */
export async function proposeRentSplit(
  leaseId: string,
  form: FormData,
  language: string,
  tenant: boolean,
): Promise<SplitOutcome> {
  if (!ID.test(leaseId)) return { status: "invalid", reason: "id" };
  const parsed = parseProposal(form, !tenant);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const path = tenant ? `/actions/propose-tenant-rent-split/${leaseId}` : `/actions/propose-rent-split/${leaseId}`;
  return outcomeOf(await postBffAction("lease.rentSplit.propose", path as `/actions/${string}`, parsed.body, language));
}

/** "Accepter": the signed-in tenant agrees to the proposal waiting. */
export async function acceptRentSplit(leaseId: string, proposalId: string, language: string): Promise<SplitOutcome> {
  if (!ID.test(leaseId) || !ID.test(proposalId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction(
      "lease.rentSplit.accept",
      `/actions/accept-tenant-rent-split/${leaseId}/${proposalId}`,
      {},
      language,
    ),
  );
}
