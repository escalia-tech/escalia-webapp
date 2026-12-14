import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  parseRentChange,
  type RentChangeOutcome,
  type RentSchedule,
  rentChangePreviewSchema,
  rentChangeRefusal,
  rentScheduleSchema,
} from "../schemas/schedule.schema";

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

const LEASE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function invalidRentChange(parsed: Extract<ReturnType<typeof parseRentChange>, { ok: false }>): RentChangeOutcome {
  switch (parsed.reason) {
    case "date":
      return { status: "invalid", reason: parsed.reason, field: parsed.field };
    case "amount":
      return { status: "invalid", reason: parsed.reason, field: parsed.field };
    case "source":
      return { status: "invalid", reason: parsed.reason, field: parsed.field };
  }
}

/** Section 6: "12 loyers passeront de 1 550,00 $ à 1 600,00 $ à partir du 1er juillet 2027", before saving. */
export async function previewRentChange(leaseId: string, form: FormData, language: string): Promise<RentChangeOutcome> {
  if (!LEASE_ID.test(leaseId)) return { status: "invalid", reason: "id" };
  const parsed = parseRentChange(form);
  if (!parsed.ok) return invalidRentChange(parsed);
  const result = await postBffAction(
    "lease.rent.preview",
    `/actions/preview-rent-change/${leaseId}`,
    parsed.body,
    language,
  );
  if (!result.ok) return { status: "refused", reason: rentChangeRefusal(result.code), message: result.message };
  const preview = rentChangePreviewSchema.safeParse(result.body);
  return preview.success ? { status: "preview", preview: preview.data } : { status: "unknown" };
}

/** BR-9: records the new rent; the same key twice records it once. */
export async function recordRentChange(
  leaseId: string,
  key: string,
  form: FormData,
  language: string,
): Promise<RentChangeOutcome> {
  if (!LEASE_ID.test(leaseId)) return { status: "invalid", reason: "id" };
  if (key.length < 8 || key.length > 80) return { status: "invalid", reason: "key" };
  const parsed = parseRentChange(form);
  if (!parsed.ok) return invalidRentChange(parsed);
  const result = await postBffAction(
    "lease.rent.change",
    `/actions/record-rent-change/${leaseId}`,
    parsed.body,
    language,
    key,
  );
  if (!result.ok) return { status: "refused", reason: rentChangeRefusal(result.code), message: result.message };
  return { status: "done" };
}
