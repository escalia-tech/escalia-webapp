import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type NoteOutcome,
  parseNote,
  type RecordPeriod,
  type RentalRecord,
  rentalRecordSchema,
} from "../schemas/rental-record.schema";

/** FR-TEN-05: the signed-in person's own record; the BFF and the core take no person, so it is never anyone else's. */
export function fetchRentalRecord(period: RecordPeriod, language: string): Promise<RentalRecord> {
  return fetchBffPage("tenant.rental-record", "/pages/my-rental-record", rentalRecordSchema, {
    language,
    query: { period },
  });
}

/** BR-4: a short note shown with one month; blank removes it. */
export async function annotateMonth(
  leaseId: string,
  month: string,
  text: string,
  language: string,
): Promise<NoteOutcome> {
  const parsed = parseNote(leaseId, month, text);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const result = await postBffAction(
    "tenant.rental-record.annotate",
    "/actions/annotate-rental-record-month",
    parsed.body,
    language,
  );
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}
