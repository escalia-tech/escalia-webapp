import "server-only";

import { validKey } from "@/features/leases/schemas/ledger.schema";
import { isApplicationError } from "@/lib/observability/errors/application-error";
import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  isId,
  type LeaseMoveOut,
  leaseMoveOutSchema,
  type MoveOutOutcome,
  parseCreditRefund,
  parseForwarding,
  parseKeys,
  type TenantMoveOut,
  tenantMoveOutSchema,
} from "../schemas/move-out.schema";

/** FR-TEN-07 BR-1: undefined when no move-out is planned yet (or not opened to the tenant); other failures throw. */
async function orNone<T>(read: () => Promise<T>): Promise<T | undefined> {
  try {
    return await read();
  } catch (error) {
    if (isApplicationError(error) && error.code === "resource.not_found") return undefined;
    throw error;
  }
}

export function fetchTenantMoveOut(leaseId: string, language: string): Promise<TenantMoveOut | undefined> {
  if (!isId(leaseId)) return Promise.resolve(undefined);
  return orNone(() =>
    fetchBffPage("tenant.move-out", "/pages/my-move-out", tenantMoveOutSchema, { language, query: { leaseId } }),
  );
}

export function fetchLeaseMoveOut(leaseId: string, language: string): Promise<LeaseMoveOut | undefined> {
  if (!isId(leaseId)) return Promise.resolve(undefined);
  return orNone(() =>
    fetchBffPage("lease.move-out", `/pages/leases/${encodeURIComponent(leaseId)}/move-out`, leaseMoveOutSchema, {
      language,
    }),
  );
}

async function send(
  operation: string,
  path: `/actions/${string}`,
  body: unknown,
  language: string,
  idempotencyKey?: string,
): Promise<MoveOutOutcome> {
  const result = await postBffAction(operation, path, body, language, idempotencyKey);
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}

export async function setForwarding(leaseId: string, form: FormData, language: string): Promise<MoveOutOutcome> {
  if (!isId(leaseId)) return { status: "invalid", reason: "id" };
  const parsed = parseForwarding(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return send("tenant.move-out.forwarding", `/actions/set-forwarding-address/${leaseId}`, parsed.body, language);
}

export async function confirmKeys(leaseId: string, language: string): Promise<MoveOutOutcome> {
  if (!isId(leaseId)) return { status: "invalid", reason: "id" };
  return send("tenant.move-out.keys", `/actions/confirm-keys-returned/${leaseId}`, {}, language);
}

export async function recordKeys(leaseId: string, form: FormData, language: string): Promise<MoveOutOutcome> {
  if (!isId(leaseId)) return { status: "invalid", reason: "id" };
  const parsed = parseKeys(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return send("lease.move-out.keys", `/actions/record-keys-returned/${leaseId}`, parsed.body, language);
}

/** FR-TEN-07 AC-3: record only the refund event; Escalia does not move money. */
export async function recordCreditRefund(
  leaseId: string,
  key: string,
  form: FormData,
  language: string,
): Promise<MoveOutOutcome> {
  if (!isId(leaseId)) return { status: "invalid", reason: "id" };
  if (!validKey(key)) return { status: "invalid", reason: "key" };
  const parsed = parseCreditRefund(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return send("lease.move-out.credit-refund", `/actions/record-credit-refund/${leaseId}`, parsed.body, language, key);
}
