import { z } from "zod";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isId(value: string): boolean {
  return ID.test(value);
}

/** FR-LEASE-06 BR-5: the value of `warning` when the notice was given outside the window. */
export const OUTSIDE_NOTICE_WINDOW = "OUTSIDE_NOTICE_WINDOW";

const notice = z.object({
  id: z.string(),
  type: z.literal("NON_RENEWAL_BY_TENANT"),
  state: z.string(),
  receivedOn: z.string(),
  effectiveOn: z.string().nullish(),
  warning: z.string().nullish(),
});

/** FR-LEASE-06 BR-5: when the term ends, the tenant's notice window, and the notice already given. */
export const tenantNonRenewalSchema = z.object({
  leaseId: z.string(),
  available: z.boolean(),
  termEndsOn: z.string().nullish(),
  windowStart: z.string().nullish(),
  windowEnd: z.string().nullish(),
  inWindowToday: z.boolean().nullish(),
  notice: notice.nullish(),
});
export type TenantNonRenewal = z.infer<typeof tenantNonRenewalSchema>;

export type NonRenewalOutcome =
  | { status: "done"; late: boolean }
  | { status: "refused"; message?: string }
  | { status: "invalid" };
