import { z } from "zod";

import { isSelfHelpBlocked } from "@/lib/self-help";

export const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const INTERAC = /^[A-Za-z0-9]{8,12}$/;
const CODE = /^[0-9]{6}$/;
export const NOTE_MAX = 300;
/** The core refuses a single payment above this amount (FR-LEDG-01). */
const MAX_CENTS = 10_000_000;

const moneySchema = z.object({ amountCents: z.number(), currency: z.literal("CAD") });

export const PAYMENT_METHODS = ["INTERAC", "CHEQUE", "CASH", "BANK_TRANSFER", "OTHER"] as const;
const methodSchema = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof methodSchema>;

export const SIGNAL_STATES = ["PENDING", "CONFIRMED", "CONFIRMED_DIFFERENT", "REJECTED", "CANCELLED"] as const;
export const REJECTION_REASONS = ["NOT_RECEIVED", "AMOUNT_MISMATCH", "TRANSFER_DECLINED", "OTHER"] as const;
const reasonSchema = z.enum(REJECTION_REASONS);
export type RejectionReason = z.infer<typeof reasonSchema>;

/** `PaymentSignal` of the core (FR-TEN-02): what a tenant said they paid, and what the landlord decided. */
export const paymentSignalSchema = z.object({
  id: z.string(),
  leaseId: z.string(),
  personId: z.string(),
  tenantName: z.string(),
  unitLabel: z.string(),
  amount: moneySchema,
  sentOn: z.string(),
  method: methodSchema,
  interacConfirmation: z.string().nullish(),
  designatedEntryId: z.string().nullish(),
  designatedLabel: z.string().nullish(),
  note: z.string().nullish(),
  state: z.enum(SIGNAL_STATES),
  confirmedAmount: moneySchema.nullish(),
  receivedOn: z.string().nullish(),
  rejectionReason: reasonSchema.nullish(),
  rejectionText: z.string().nullish(),
  createdAt: z.string(),
  decidedAt: z.string().nullish(),
  ageDays: z.number(),
  /** BR-10: a payment already recorded on the lease that looks like this one, to link instead of posting again. */
  matchingPayment: z.object({ entryId: z.string(), amount: moneySchema, effectiveOn: z.string() }).nullish(),
});
export type PaymentSignal = z.infer<typeof paymentSignalSchema>;

export const paymentSignalListSchema = z.object({ items: z.array(paymentSignalSchema) });

/** `TenantRent` of the core (FR-TEN-02 BR-1, BR-3): the tenant's rent card. */
export const tenantRentSchema = z.object({
  leaseId: z.string(),
  balance: moneySchema.nullish(),
  pending: moneySchema,
  balanceStatus: z.enum(["AVAILABLE", "UNAVAILABLE"]),
  balanceAfterConfirmation: moneySchema.nullish(),
  share: moneySchema.nullish(),
  suggestedAmount: moneySchema.nullish(),
  overdue: moneySchema.nullish(),
  monthlyRent: moneySchema.nullish(),
  nextRent: z.object({ amount: moneySchema, dueOn: z.string() }).nullish(),
  openCharges: z.array(
    z.object({ entryId: z.string(), label: z.string(), effectiveOn: z.string(), open: moneySchema }),
  ),
  instructions: z.object({
    methods: z.array(methodSchema),
    defaultMethod: methodSchema,
    depositEmail: z.string().nullish(),
    previousDepositEmail: z.string().nullish(),
    previousUntil: z.string().nullish(),
    autodepositDeclared: z.boolean(),
    paymentCode: z.string().nullish(),
    /** FR-TEN-03 BR-7: the organization's words for the accepted methods. */
    methodTexts: z
      .array(z.object({ method: methodSchema, textFr: z.string().nullish(), textEn: z.string().nullish() }))
      .nullish(),
    otherMethodLabel: z.string().nullish(),
    /** FR-TEN-03 BR-3: `defaultMethod` is the tenant's own choice. */
    chosen: z.boolean().nullish(),
  }),
  signals: z.array(paymentSignalSchema),
});
export type TenantRent = z.infer<typeof tenantRentSchema>;

export const tenantPaymentPlanProgressSchema = z.object({
  leaseId: z.string().regex(ID),
  status: z.enum(["NONE", "ACTIVE", "AT_RISK", "BROKEN", "COMPLETED"]),
  paidBeyondRegularRentCents: z.number().int().nonnegative(),
  instalments: z.array(
    z.object({
      dueOn: z.string().regex(DAY),
      amountCents: z.number().int().positive(),
      cumulativeDueCents: z.number().int().positive(),
      status: z.enum(["PENDING", "MET", "AT_RISK", "MISSED"]),
    }),
  ),
});
export type TenantPaymentPlanProgress = z.infer<typeof tenantPaymentPlanProgressSchema>;

/** `DepositEmail` of the core (FR-TEN-02 BR-2): the organization's, or a building's own when `buildingId` is set. */
export const depositEmailSchema = z.object({
  buildingId: z.string().nullish(),
  buildingName: z.string().nullish(),
  email: z.string().nullish(),
  verifiedAt: z.string().nullish(),
  autodepositDeclared: z.boolean(),
  pendingEmail: z.string().nullish(),
  pendingExpiresAt: z.string().nullish(),
  previousEmail: z.string().nullish(),
  previousUntil: z.string().nullish(),
});
export type DepositEmail = z.infer<typeof depositEmailSchema>;

/** The organization's deposit email and the buildings that have their own. */
export const depositEmailListSchema = z.object({
  organization: depositEmailSchema,
  buildings: z.array(depositEmailSchema),
});
export type DepositEmailList = z.infer<typeof depositEmailListSchema>;

export type Problem =
  | "id"
  | "amount"
  | "day"
  | "method"
  | "interac"
  | "note"
  | "reason"
  | "email"
  | "code"
  | "selection";
export type Parsed<T> = { ok: true; body: T } | { ok: false; reason: Problem };

/** What a person types in dollars ("1 550,00" or "1550.5") as cents; undefined when it is not an amount. */
export function toCents(typed: unknown): number | undefined {
  if (typeof typed !== "string") return undefined;
  const text = typed.replace(/[\s $]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return undefined;
  const cents = Math.round(Number(text) * 100);
  return cents >= 1 && cents <= MAX_CENTS ? cents : undefined;
}

function text(form: FormData, name: string): string | undefined {
  const value = form.get(name);
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function day(form: FormData, name: string): string | undefined {
  const value = form.get(name);
  return typeof value === "string" && DAY.test(value) ? value : undefined;
}

export interface SignalBody {
  amountCents: number;
  sentOn: string;
  method: PaymentMethod;
  interacConfirmation?: string;
  designatedEntryId?: string;
  note?: string;
  confirmed?: boolean;
}

/** Reads "J'ai payé" (BR-4): an amount, the day it was sent, how, and what it may say. */
export function parseSignal(form: FormData): Parsed<SignalBody> {
  const amountCents = toCents(form.get("amount"));
  if (amountCents === undefined) return { ok: false, reason: "amount" };
  const sentOn = day(form, "sentOn");
  if (!sentOn) return { ok: false, reason: "day" };
  const method = methodSchema.safeParse(form.get("method"));
  if (!method.success) return { ok: false, reason: "method" };
  const interac = text(form, "interacConfirmation");
  if (interac !== undefined && !INTERAC.test(interac)) return { ok: false, reason: "interac" };
  const designated = text(form, "designatedEntryId");
  if (designated !== undefined && !ID.test(designated)) return { ok: false, reason: "id" };
  const note = text(form, "note");
  if (note !== undefined && note.length > NOTE_MAX) return { ok: false, reason: "note" };
  return {
    ok: true,
    body: {
      amountCents,
      sentOn,
      method: method.data,
      ...(interac ? { interacConfirmation: interac.toUpperCase() } : {}),
      ...(designated ? { designatedEntryId: designated } : {}),
      ...(note ? { note } : {}),
      ...(form.get("confirmed") === "true" ? { confirmed: true } : {}),
    },
  };
}

/** Reads "Confirmer la sélection" (BR-6): the rows checked and one received date. */
export function parseConfirm(form: FormData): Parsed<{ signalIds: string[]; receivedOn: string }> {
  const ids = form.getAll("signalId").filter((id): id is string => typeof id === "string");
  if (ids.length === 0 || ids.length > 50 || ids.some((id) => !ID.test(id))) return { ok: false, reason: "selection" };
  const receivedOn = day(form, "receivedOn");
  if (!receivedOn) return { ok: false, reason: "day" };
  return { ok: true, body: { signalIds: ids, receivedOn } };
}

/** Reads "Confirmer un autre montant": the amount received, the day and why it differs. */
export function parseDifferent(form: FormData): Parsed<{ amountCents: number; receivedOn: string; note: string }> {
  const amountCents = toCents(form.get("amount"));
  if (amountCents === undefined) return { ok: false, reason: "amount" };
  const receivedOn = day(form, "receivedOn");
  if (!receivedOn) return { ok: false, reason: "day" };
  const note = text(form, "note");
  if (note === undefined || note.length > NOTE_MAX) return { ok: false, reason: "note" };
  return { ok: true, body: { amountCents, receivedOn, note } };
}

/** Reads "Rejeter": a reason from the list; "Autre" needs a few words (BR-6). */
export function parseReject(form: FormData): Parsed<{ reason: RejectionReason; text?: string }> {
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!reason.success) return { ok: false, reason: "reason" };
  const said = text(form, "text");
  if ((reason.data === "OTHER" && said === undefined) || (said !== undefined && said.length > NOTE_MAX))
    return { ok: false, reason: "note" };
  return { ok: true, body: { reason: reason.data, ...(said ? { text: said } : {}) } };
}

/** Reads the deposit email form (BR-2). */
export function parseDepositEmail(form: FormData): Parsed<{ email: string; autodepositDeclared: boolean }> {
  const email = text(form, "email");
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, reason: "email" };
  return { ok: true, body: { email, autodepositDeclared: form.get("autodepositDeclared") === "on" } };
}

/** Reads the 6-digit code sent to the new address. */
export function parseCode(form: FormData): Parsed<{ code: string }> {
  const code = text(form, "code")?.replace(/\s/g, "");
  return code && CODE.test(code) ? { ok: true, body: { code } } : { ok: false, reason: "code" };
}

/** A refusal of the core worth its own step: the tenant may still go on (BR-4, BR-5). */
export type Warning = "duplicate" | "large";

export type Outcome =
  | { status: "done" }
  | { status: "invalid"; reason: Problem }
  | { status: "warning"; warning: Warning; message: string | undefined }
  /** `selfHelp`: the text mentions a forbidden action (FR-ARR-06); the form explains and offers what to do instead. */
  | { status: "refused"; message: string | undefined; selfHelp?: true }
  /** The core wants a recent sign-in before this action (a deposit email change). */
  | { status: "reauthenticate" };

export const REAUTHENTICATE = "auth.reauthentication_required";

const WARNINGS: Record<string, Warning> = {
  "ledger.signal.duplicate": "duplicate",
  "ledger.signal.large": "large",
};

/** Turns the BFF's answer into what the form shows. */
export function outcomeOf(
  result: { ok: true } | { ok: false; code: string | undefined; message: string | undefined },
): Outcome {
  if (result.ok) return { status: "done" };
  if (result.code === REAUTHENTICATE) return { status: "reauthenticate" };
  if (isSelfHelpBlocked(result.code)) return { status: "refused", message: result.message, selfHelp: true };
  const warning = result.code ? WARNINGS[result.code] : undefined;
  return warning
    ? { status: "warning", warning, message: result.message }
    : { status: "refused", message: result.message };
}
