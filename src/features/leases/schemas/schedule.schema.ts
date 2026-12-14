import { z } from "zod";

import { dollarsToCents } from "./leases.schema";

export const SCHEDULE_LINE_TYPES = ["RENT", "PARKING", "SERVICE"] as const;
export const SCHEDULE_LINE_STATES = ["PLANNED", "POSTED", "CANCELLED"] as const;

/** How a prorated line was computed: rent × days / days in that month (FR-LEDG-02 BR-10). */
export const prorationSchema = z.object({
  rentCents: z.number().int(),
  days: z.number().int(),
  daysInMonth: z.number().int(),
});
export type Proration = z.infer<typeof prorationSchema>;

/** One period of the rent schedule (`ScheduleLine` of the core). */
export const scheduleLineSchema = z.object({
  id: z.string(),
  type: z.enum(SCHEDULE_LINE_TYPES),
  periodStart: z.string(),
  periodEnd: z.string(),
  dueOn: z.string(),
  amountCents: z.number().int(),
  state: z.enum(SCHEDULE_LINE_STATES),
  proration: prorationSchema.nullish(),
  entryId: z.string().nullish(),
});
export type ScheduleLine = z.infer<typeof scheduleLineSchema>;

/** The schedule of a lease from the current period on, at most 12 lines (`RentSchedule` of the core). */
export const rentScheduleSchema = z.object({
  leaseId: z.string(),
  items: z.array(scheduleLineSchema),
});
export type RentSchedule = z.infer<typeof rentScheduleSchema>;

/** What the tenant still has to pay, soonest first ("Mes prochains paiements", FR-LEDG-02 section 7). */
export function comingPayments(schedule: RentSchedule, count: number): ScheduleLine[] {
  return schedule.items.filter((line) => line.state === "PLANNED").slice(0, count);
}

/** Where a new rent comes from (FR-LEDG-02 BR-9); a renewal changes it through the lease events instead. */
export const RENT_CHANGE_SOURCES = ["TAL_DECISION", "AGREEMENT"] as const;
export type RentChangeSource = (typeof RENT_CHANGE_SOURCES)[number];

/** A new rent from the first day of a period (`RentChangeInput` of the core). */
export type RentChangeBody = { effectiveFrom: string; rentCents: number; source: RentChangeSource };

/** What the change would do before it is saved (`RentChangePreview` of the core, section 6). */
export const rentChangePreviewSchema = z.object({
  effectiveFrom: z.string(),
  fromCents: z.number().int(),
  toCents: z.number().int(),
  lines: z.number().int(),
});
export type RentChangePreview = z.infer<typeof rentChangePreviewSchema>;

/** The refusals of a rent change, by the core's code, as message keys under `leases.schedule.change.refused`. */
export const RENT_CHANGE_REFUSALS = {
  "ledger.schedule.none": "none",
  "ledger.rent_change.not_period_start": "notPeriodStart",
  "ledger.rent_change.exists": "exists",
  "ledger.rent_change.same": "same",
  "ledger.idempotency.conflict": "conflict",
} as const;
export type RentChangeRefusal = (typeof RENT_CHANGE_REFUSALS)[keyof typeof RENT_CHANGE_REFUSALS];

export function rentChangeRefusal(code: string | undefined): RentChangeRefusal | undefined {
  return code !== undefined && code in RENT_CHANGE_REFUSALS
    ? RENT_CHANGE_REFUSALS[code as keyof typeof RENT_CHANGE_REFUSALS]
    : undefined;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RENT_CENTS = 100_000_000;

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export type ParsedRentChange =
  | { ok: true; body: RentChangeBody }
  | { ok: false; reason: "date"; field: "effectiveFrom" }
  | { ok: false; reason: "amount"; field: "rent" }
  | { ok: false; reason: "source"; field: "source" };

/** The landlord's form: the first day of the new rent, the monthly rent in dollars, and where it comes from. */
export function parseRentChange(form: FormData): ParsedRentChange {
  const effectiveFrom = text(form, "effectiveFrom");
  if (!DAY.test(effectiveFrom)) return { ok: false, reason: "date", field: "effectiveFrom" };
  const rentCents = dollarsToCents(text(form, "rent"));
  if (rentCents === undefined || rentCents > MAX_RENT_CENTS) return { ok: false, reason: "amount", field: "rent" };
  const source = text(form, "source");
  if (!RENT_CHANGE_SOURCES.includes(source as RentChangeSource))
    return { ok: false, reason: "source", field: "source" };
  return { ok: true, body: { effectiveFrom, rentCents, source: source as RentChangeSource } };
}

export type RentChangeOutcome =
  | { status: "preview"; preview: RentChangePreview }
  | { status: "done" }
  | { status: "invalid"; reason: "id" | "key" }
  | { status: "invalid"; reason: "date"; field: "effectiveFrom" }
  | { status: "invalid"; reason: "amount"; field: "rent" }
  | { status: "invalid"; reason: "source"; field: "source" }
  | { status: "refused"; reason: RentChangeRefusal | undefined; message: string | undefined }
  | { status: "unknown" };

/** The message key, under `leases.schedule.change`, of an outcome that did not go through. */
export function rentChangeProblem(outcome: RentChangeOutcome): string | undefined {
  if (outcome.status === "invalid") {
    return `invalid.${outcome.reason === "id" || outcome.reason === "key" ? "reload" : outcome.reason}`;
  }
  if (outcome.status === "refused") return outcome.reason ? `refused.${outcome.reason}` : "refused.other";
  if (outcome.status === "unknown") return "refused.other";
  return undefined;
}
