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
  threadId: z.string().nullish(),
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
  introduction: z.string().nullish(),
  closing: z.string().nullish(),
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

const workflowStatus = z.enum([
  "AWAITING_SIGNATURES",
  "DECLINED",
  "EXPIRED",
  "WITHDRAWN",
  "REVIEW_REQUIRED",
  "ACTIVE",
  "SIGNED",
  "DELIVERED",
  "DEADLINE_PASSED",
  "CLOSED",
]);
const paymentPlanProgress = z.object({
  status: z.enum(["ACTIVE", "AT_RISK", "BROKEN", "COMPLETED"]),
  paidBeyondRegularRentCents: z.number().int().nonnegative(),
  instalments: z.array(
    z.object({
      dueOn: z.iso.date(),
      amountCents: z.number().int().positive(),
      cumulativeDueCents: z.number().int().positive(),
      status: z.enum(["PENDING", "MET", "AT_RISK", "MISSED"]),
    }),
  ),
});
const deliveryMethod = z.enum(["REGISTERED_MAIL", "BAILIFF"]);
const workflowDocument = z.object({
  documentId: z.uuid(),
  requestId: z.uuid(),
  status: workflowStatus,
  recipients: z.array(z.uuid()),
  deliveredOn: z.iso.date().nullish(),
  deadline: z.iso.date().nullish(),
  paymentPlanProgress: paymentPlanProgress.nullish(),
});
export const arrearsEscalationSchema = z.object({
  paymentPlan: workflowDocument.nullish(),
  formalDemand: workflowDocument.nullish(),
  emailDeliveries: z
    .array(
      z.object({
        recipientId: z.uuid(),
        status: z.string(),
        queuedAt: z.iso.datetime({ offset: true }),
        acceptedAt: z.iso.datetime({ offset: true }).nullish(),
        confirmedAt: z.iso.datetime({ offset: true }).nullish(),
      }),
    )
    .nullish(),
  recipientNames: z.record(z.string(), z.string()).nullish(),
  deliveries: z.array(
    z.object({
      recipientId: z.uuid(),
      method: z.enum(["REGISTERED_MAIL", "BAILIFF", "ESCALIA_EMAIL"]),
      reference: z.string(),
      documentId: z.uuid(),
      deliveredOn: z.iso.date(),
    }),
  ),
});
export type ArrearsEscalation = z.infer<typeof arrearsEscalationSchema>;

export const evidencePackInputSchema = z
  .object({
    periodStart: z.iso.date().optional(),
    periodEnd: z.iso.date().optional(),
    includeReceipts: z.boolean().default(true),
    selectedMessageIds: z
      .array(z.uuid())
      .max(200)
      .refine((ids) => new Set(ids).size === ids.length),
    selectedDocumentIds: z
      .array(z.uuid())
      .max(50)
      .refine((ids) => new Set(ids).size === ids.length),
  })
  .refine((input) => !input.periodStart || !input.periodEnd || input.periodStart <= input.periodEnd);
export type EvidencePackInput = z.input<typeof evidencePackInputSchema>;

export const evidencePackSchema = z
  .object({
    requestId: z.uuid(),
    state: z.enum(["QUEUED", "BUILDING", "READY", "FAILED"]),
    documentId: z.uuid().optional(),
    version: z.number().int().positive().optional(),
    sha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    pageCount: z.number().int().positive().optional(),
    sizeBytes: z.number().int().positive().optional(),
    generatedAt: z.iso.datetime({ offset: true }).optional(),
  })
  .superRefine((pack, context) => {
    if (
      pack.state === "READY" &&
      (!pack.documentId || !pack.version || !pack.sha256 || !pack.pageCount || !pack.sizeBytes || !pack.generatedAt)
    ) {
      context.addIssue({ code: "custom", message: "Ready evidence packs require document integrity metadata" });
    }
  });
export type EvidencePack = z.infer<typeof evidencePackSchema>;
export type SavedDraft = z.infer<typeof savedDraftSchema>;
export const noticeTextSchema = z.object({
  introduction: z.string().trim().max(500),
  closing: z.string().trim().max(500),
});
export type NoticeText = z.infer<typeof noticeTextSchema>;

export function canRequestArrearsSignature(status: z.infer<typeof workflowStatus> | undefined) {
  return (
    status === undefined ||
    status === "DECLINED" ||
    status === "EXPIRED" ||
    status === "WITHDRAWN" ||
    status === "REVIEW_REQUIRED"
  );
}

export const proofFieldsSchema = z.object({
  recipientId: z.uuid(),
  method: deliveryMethod,
  reference: z.string().trim().min(1).max(120),
  deliveredOn: z.iso.date(),
});

export const MAX_DELIVERY_PROOF_BYTES = 5 * 1024 * 1024;

export const REMINDER_TONES = ["CORDIAL", "NEUTRE", "FERME"] as const;
const reminderToneSchema = z.enum(REMINDER_TONES);
export const arrearsSettingsSchema = z.object({
  thresholdCents: z.number(),
  reminderTone: reminderToneSchema.optional(),
  // The core sends null when no personal line was written.
  personalLine: z.string().nullish(),
  remindOnDay1: z.boolean().optional(),
  remindOnDay5: z.boolean().optional(),
  remindOnDay10: z.boolean().optional(),
});
export type ArrearsSettings = z.infer<typeof arrearsSettingsSchema>;

export const LEASE_REMINDER_DAYS = [1, 5, 10] as const;
export const leaseReminderSettingsSchema = z.object({
  reminderTone: reminderToneSchema.nullish(),
  personalLine: z.string().nullable().optional(),
  remindOnDay1: z.boolean().nullish(),
  remindOnDay5: z.boolean().nullish(),
  remindOnDay10: z.boolean().nullish(),
});
export type LeaseReminderSettings = z.infer<typeof leaseReminderSettingsSchema>;

export const renewalWindowSchema = z.object({
  leaseId: z.uuid(),
  unitId: z.uuid(),
  buildingCode: z.string(),
  unitLabel: z.string(),
  termEnd: z.iso.date().nullable().optional(),
  termKind: z.enum(["FIXED_12_MONTHS_OR_MORE", "FIXED_LESS_THAN_12_MONTHS", "INDETERMINATE"]),
  landlordWindowStart: z.iso.date().nullable().optional(),
  landlordWindowEnd: z.iso.date().nullable().optional(),
  tenantWindowStart: z.iso.date().nullable().optional(),
  tenantWindowEnd: z.iso.date().nullable().optional(),
  dateRequired: z.boolean(),
  packVersion: z.string(),
  computation: z.array(
    z.object({
      ruleKey: z.string(),
      operation: z.enum(["ADD_DAYS", "SUBTRACT_MONTHS", "SUBTRACT_DAYS", "USE_DATE"]),
      amount: z.number().int().min(0),
      date: z.iso.date(),
    }),
  ),
});

export const renewalCalendarSchema = z.object({ items: z.array(renewalWindowSchema) });
export type RenewalWindow = z.infer<typeof renewalWindowSchema>;
export type RenewalCalendar = z.infer<typeof renewalCalendarSchema>;

export type ArrearsProblem =
  | "id"
  | "until"
  | "threshold"
  | "reminderTone"
  | "reminderSteps"
  | "personalLine"
  | "instalments";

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
  const personalLine = form.get("personalLine");
  if (typeof personalLine !== "string" || Array.from(personalLine.trim()).length > 300) {
    return { ok: false, reason: "personalLine" };
  }
  return {
    ok: true,
    body: {
      ...threshold.body,
      reminderTone: tone.data,
      personalLine: personalLine.trim(),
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
  const personalLine = form.get("personalLine");
  if (typeof personalLine === "string") {
    const normalized = personalLine.trim();
    if (Array.from(normalized).length > 300) return { ok: false, reason: "personalLine" };
    body.personalLine = normalized === "" ? null : normalized;
  }
  return { ok: true, body };
}
