import { z } from "zod";

/** FR-TEN-05 "Mon dossier de locataire", as the core's RentalRecord is shaped (escalia-contracts ledger.yaml). */
export const RECORD_PERIODS = ["LAST_12", "LAST_24", "ALL"] as const;
export type RecordPeriod = (typeof RECORD_PERIODS)[number];
export const MONTH_STATUSES = ["ON_TIME", "LATE_1_5", "LATE_6_PLUS", "PARTIAL", "NOT_TRACKED"] as const;
export type MonthStatus = (typeof MONTH_STATUSES)[number];

/** BR-4: a note on a month is 200 characters at most. */
export const NOTE_MAX = 200;

const month = z.object({
  month: z.string(),
  status: z.enum(MONTH_STATUSES),
  dueOn: z.string().nullish(),
  dueCents: z.number().int().nullish(),
  receivedCents: z.number().int().nullish(),
  receivedOn: z.string().nullish(),
  note: z.string().nullish(),
});

export const rentalRecordSchema = z.object({
  period: z.enum(RECORD_PERIODS),
  tracked: z.number().int(),
  onTimeOrWithin5: z.number().int(),
  leases: z.array(
    z.object({
      leaseId: z.string(),
      city: z.string(),
      postalPrefix: z.string(),
      startMonth: z.string(),
      endMonth: z.string().nullish(),
      months: z.array(month),
    }),
  ),
});
export type RentalRecord = z.infer<typeof rentalRecordSchema>;
export type RecordMonth = z.infer<typeof month>;

export function parsePeriod(value: string | string[] | undefined): RecordPeriod {
  const one = Array.isArray(value) ? value[0] : value;
  return RECORD_PERIODS.find((period) => period === one) ?? "LAST_12";
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export type NoteProblem = "id" | "month" | "long";
export type NoteOutcome =
  | { status: "done" }
  | { status: "invalid"; reason: NoteProblem }
  | { status: "refused"; message: string | undefined };

/** The body of "annotate a month": a blank note removes it (sent as null). */
export function parseNote(
  leaseId: string,
  monthValue: string,
  text: string,
): { ok: true; body: { leaseId: string; month: string; note: string | null } } | { ok: false; reason: NoteProblem } {
  if (!ID.test(leaseId)) return { ok: false, reason: "id" };
  if (!MONTH.test(monthValue)) return { ok: false, reason: "month" };
  const note = text.trim();
  if (note.length > NOTE_MAX) return { ok: false, reason: "long" };
  return { ok: true, body: { leaseId, month: monthValue, note: note === "" ? null : note } };
}

/** The months of the summary that were paid on time or within the 5 days of grace, as a share of those tracked. */
export function withinGraceShare(record: Pick<RentalRecord, "tracked" | "onTimeOrWithin5">): number | null {
  return record.tracked === 0 ? null : Math.round((record.onTimeOrWithin5 / record.tracked) * 100);
}
