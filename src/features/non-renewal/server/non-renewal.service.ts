import "server-only";

import { isApplicationError } from "@/lib/observability/errors/application-error";
import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  isId,
  type NonRenewalOutcome,
  OUTSIDE_NOTICE_WINDOW,
  type TenantNonRenewal,
  tenantNonRenewalSchema,
} from "../schemas/non-renewal.schema";

/** FR-LEASE-06 BR-5: undefined for an occupant or a guarantor (404); other failures throw. */
export async function fetchTenantNonRenewal(leaseId: string, language: string): Promise<TenantNonRenewal | undefined> {
  if (!isId(leaseId)) return undefined;
  try {
    return await fetchBffPage("tenant.non-renewal", "/pages/my-non-renewal", tenantNonRenewalSchema, {
      language,
      query: { leaseId },
    });
  } catch (error) {
    if (isApplicationError(error) && error.code === "resource.not_found") return undefined;
    throw error;
  }
}

export async function giveNonRenewalNotice(leaseId: string, language: string): Promise<NonRenewalOutcome> {
  if (!isId(leaseId)) return { status: "invalid" };
  const result = await postBffAction(
    "tenant.non-renewal.give",
    `/actions/give-non-renewal-notice/${leaseId}`,
    {},
    language,
  );
  if (!result.ok) return { status: "refused", message: result.message };
  const parsed = tenantNonRenewalSchema.safeParse(result.body);
  return { status: "done", late: parsed.success && parsed.data.notice?.warning === OUTSIDE_NOTICE_WINDOW };
}
