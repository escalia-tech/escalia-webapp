import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  parseYear,
  type ReceiptList,
  type ReceiptOutcome,
  receiptListSchema,
  type StatementList,
  statementListSchema,
} from "../schemas/receipts.schema";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Receipts and statements are a panel of the lease: when they cannot be read the rest still shows (null). */
async function orNull<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch {
    return null;
  }
}

export function fetchLeaseReceipts(leaseId: string, language: string): Promise<ReceiptList | null> {
  return orNull(() =>
    fetchBffPage("lease.receipts", `/pages/leases/${encodeURIComponent(leaseId)}/receipts`, receiptListSchema, {
      language,
    }),
  );
}

export function fetchLeaseStatements(leaseId: string, language: string): Promise<StatementList | null> {
  return orNull(() =>
    fetchBffPage(
      "lease.annual-statements",
      `/pages/leases/${encodeURIComponent(leaseId)}/annual-statements`,
      statementListSchema,
      { language },
    ),
  );
}

export function fetchTenantReceipts(leaseId: string, language: string): Promise<ReceiptList | null> {
  return orNull(() =>
    fetchBffPage("tenant.receipts", `/pages/tenant/leases/${encodeURIComponent(leaseId)}/receipts`, receiptListSchema, {
      language,
    }),
  );
}

export function fetchTenantStatements(leaseId: string, language: string): Promise<StatementList | null> {
  return orNull(() =>
    fetchBffPage(
      "tenant.annual-statements",
      `/pages/tenant/leases/${encodeURIComponent(leaseId)}/annual-statements`,
      statementListSchema,
      { language },
    ),
  );
}

/** BR-4: "Renvoyer" sends the same receipt again to the tenants. */
export async function resendReceipt(leaseId: string, receiptId: string, language: string): Promise<ReceiptOutcome> {
  if (!ID.test(leaseId) || !ID.test(receiptId)) return { status: "invalid", reason: "id" };
  const result = await postBffAction(
    "lease.receipt.resend",
    `/actions/resend-receipt/${leaseId}/${receiptId}`,
    {},
    language,
  );
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}

/** BR-6: the statements of a year that has ended, one per tenant; made again, they replace the earlier ones. */
export async function generateStatements(
  leaseId: string,
  form: FormData,
  currentYear: number,
  language: string,
): Promise<ReceiptOutcome> {
  if (!ID.test(leaseId)) return { status: "invalid", reason: "id" };
  const year = parseYear(form.get("year"), currentYear);
  if (year === null) return { status: "invalid", reason: "year" };
  const result = await postBffAction(
    "lease.annual-statements.generate",
    `/actions/generate-annual-statements/${leaseId}`,
    { year },
    language,
  );
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}
