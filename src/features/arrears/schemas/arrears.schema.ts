import { z } from "zod";

export const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** BR-3: a pause ends at most 60 days ahead. */
export const PAUSE_DAYS = 60;
/** BR-1: the threshold goes from 0 to 100 $. */
export const MAX_THRESHOLD_CENTS = 10_000;

const moneySchema = z.object({ amountCents: z.number(), currency: z.literal("CAD") });

export const CASE_STATES = ["OPEN", "PAUSED", "PAYMENT_SIGNALLED", "PLAN", "ESCALATED", "RESOLVED"] as const;
export type CaseState = (typeof CASE_STATES)[number];

/** `ArrearsCase` of the core (FR-ARR-01): a lease's rent unpaid past its due date. */
export const arrearsCaseSchema = z.object({
  id: z.string(),
  leaseId: z.string(),
  buildingId: z.string().nullish(),
  unitLabel: z.string(),
  tenantNames: z.array(z.string()),
  state: z.enum(CASE_STATES),
  openedOn: z.string(),
  oldestDueOn: z.string(),
  daysLate: z.number(),
  amountAtOpen: moneySchema,
  amountDue: moneySchema,
  overThreeWeeks: z.boolean(),
  pausedUntil: z.string().nullish(),
  resolvedOn: z.string().nullish(),
});
export type ArrearsCase = z.infer<typeof arrearsCaseSchema>;

export const arrearsCaseListSchema = z.object({ items: z.array(arrearsCaseSchema) });

const draftLineSchema = z.object({ dueOn: z.iso.date(), amountCents: z.number().int().positive() });
const savedDraftSchema = z.object({
  id: z.uuid(),
  lines: z.array(draftLineSchema),
  acknowledgedNoReminder: z.boolean(),
});
export const draftInstalmentsSchema = z.array(draftLineSchema).min(1).max(12);
export const reviewedRentSchema = z.array(draftLineSchema).min(1);
export const arrearsPreparationSchema = z.object({
  arrears: arrearsCaseSchema,
  businessDate: z.iso.date(),
  reminderRecorded: z.boolean(),
  rentCharges: z.array(draftLineSchema),
  paymentPlan: savedDraftSchema.nullish(),
  formalDemand: savedDraftSchema.nullish(),
});
export type ArrearsPreparation = z.infer<typeof arrearsPreparationSchema>;

export const REMINDER_TONES = ["CORDIAL", "NEUTRE", "FERME"] as const;
const reminderToneSchema = z.enum(REMINDER_TONES);
export const arrearsSettingsSchema = z.object({
  thresholdCents: z.number(),
  reminderTone: reminderToneSchema.optional(),
  remindOnDay1: z.boolean().optional(),
  remindOnDay5: z.boolean().optional(),
  remindOnDay10: z.boolean().optional(),
});
export type ArrearsSettings = z.infer<typeof arrearsSettingsSchema>;

export const LEASE_REMINDER_DAYS = [1, 5, 10] as const;
export const leaseReminderSettingsSchema = z.object({
  reminderTone: reminderToneSchema.nullish(),
  remindOnDay1: z.boolean().nullish(),
  remindOnDay5: z.boolean().nullish(),
  remindOnDay10: z.boolean().nullish(),
});
export type LeaseReminderSettings = z.infer<typeof leaseReminderSettingsSchema>;

export type ArrearsProblem = "id" | "until" | "threshold" | "reminderTone" | "reminderSteps" | "instalments";

export type ArrearsOutcome =
  | { status: "done" }
  | { status: "invalid"; reason: ArrearsProblem }
  | { status: "refused"; message: string | undefined };

type Parsed<T> = { ok: true; body: T } | { ok: false; reason: ArrearsProblem };

/** "Mettre en pause": without a date, until resumed; with one, a day between today and 60 days ahead. */
export function parsePause(form: FormData): Parsed<{ until?: string }> {
  const value = form.get("until");
  const until = typeof value === "string" ? value.trim() : "";
  if (until === "") return { ok: true, body: {} };
  return DAY.test(until) ? { ok: true, body: { until } } : { ok: false, reason: "until" };
}

/** The threshold typed in dollars ("10", "12,50"), in cents from 0 to 100 $. */
export function parseThreshold(form: FormData): Parsed<{ thresholdCents: number }> {
  const value = form.get("threshold");
  const text = typeof value === "string" ? value.trim().replace(",", ".") : "";
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return { ok: false, reason: "threshold" };
  const thresholdCents = Math.round(Number(text) * 100);
  return thresholdCents <= MAX_THRESHOLD_CENTS
    ? { ok: true, body: { thresholdCents } }
    : { ok: false, reason: "threshold" };
}

export function parseSettings(form: FormData): Parsed<ArrearsSettings> {
  const threshold = parseThreshold(form);
  if (!threshold.ok || !form.has("reminderTone")) return threshold;
  const tone = reminderToneSchema.safeParse(form.get("reminderTone"));
  if (!tone.success) return { ok: false, reason: "reminderTone" };
  return {
    ok: true,
    body: {
      ...threshold.body,
      reminderTone: tone.data,
      remindOnDay1: form.get("remindOnDay1") === "on",
      remindOnDay5: form.get("remindOnDay5") === "on",
      remindOnDay10: form.get("remindOnDay10") === "on",
    },
  };
}

export function outcomeOf(
  result: { ok: true } | { ok: false; code: string | undefined; message: string | undefined },
): ArrearsOutcome {
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}

/** An omitted field inherits the organization setting, while "disabled" is an explicit override. */
export function parseLeaseReminderSettings(form: FormData): Parsed<LeaseReminderSettings> {
  const body: LeaseReminderSettings = {};
  const tone = form.get("reminderTone");
  if (tone !== null && tone !== "inherit") {
    const parsed = reminderToneSchema.safeParse(tone);
    if (!parsed.success) return { ok: false, reason: "reminderTone" };
    body.reminderTone = parsed.data;
  }
  for (const day of LEASE_REMINDER_DAYS) {
    const field = `remindOnDay${day}` as const;
    const value = form.get(field);
    if (value === null || value === "inherit") continue;
    if (value !== "enabled" && value !== "disabled") return { ok: false, reason: "reminderSteps" };
    body[field] = value === "enabled";
  }
  return { ok: true, body };
}
