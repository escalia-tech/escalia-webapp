import { z } from "zod";

import { PAYMENT_METHODS, type PaymentMethod } from "@/features/rent-payments/schemas/rent-payments.schema";

const methodSchema = z.enum(PAYMENT_METHODS);

/** `PaymentMethodRequest` of the core (FR-TEN-03 BR-5, BR-8). */
export const methodRequestSchema = z.object({
  id: z.string(),
  kind: z.enum(["ADD_METHOD", "REMOVE_METHOD"]),
  method: methodSchema,
  personId: z.string(),
  tenantName: z.string(),
  note: z.string().nullish(),
  state: z.enum(["PENDING", "ACCEPTED", "DECLINED"]),
  createdAt: z.string(),
  decidedAt: z.string().nullish(),
  reason: z.string().nullish(),
});
export type MethodRequest = z.infer<typeof methodRequestSchema>;

/** `TenantPaymentMethod` of the core: what the tenant sees under "Mode de paiement". */
export const tenantPaymentMethodSchema = z.object({
  accepted: z.array(methodSchema),
  otherMethodLabel: z.string().nullish(),
  method: methodSchema,
  chosen: z.boolean(),
  chequeAccepted: z.boolean(),
  postdatedChequesVoluntary: z.boolean(),
  postdatedChosenAt: z.string().nullish(),
  requests: z.array(methodRequestSchema),
});
export type TenantPaymentMethod = z.infer<typeof tenantPaymentMethodSchema>;

/** `LeasePaymentMethods` of the core: the landlord's view on the lease. */
export const leasePaymentMethodsSchema = z.object({
  hasTerms: z.boolean(),
  accepted: z.array(methodSchema),
  otherMethodLabel: z.string().nullish(),
  tenants: z.array(
    z.object({
      personId: z.string(),
      name: z.string(),
      method: methodSchema,
      chosen: z.boolean(),
      postdatedChequesVoluntary: z.boolean(),
    }),
  ),
  requests: z.array(methodRequestSchema),
});
export type LeasePaymentMethods = z.infer<typeof leasePaymentMethodsSchema>;

/** `PaymentMethodInstruction` of the core (BR-7). */
export const instructionSchema = z.object({
  method: methodSchema,
  textFr: z.string().nullish(),
  textEn: z.string().nullish(),
});
export const instructionsSchema = z.object({ items: z.array(instructionSchema) });
export type Instruction = z.infer<typeof instructionSchema>;

export const OTHER_LABEL_MAX = 60;
export const NOTE_MAX = 500;
export const TEXT_MAX = 500;

export type MethodProblem = "id" | "method" | "methods" | "otherLabel" | "note" | "reason" | "text";
type Parsed<T> = { ok: true; body: T } | { ok: false; reason: MethodProblem };

function method(value: FormDataEntryValue | null): PaymentMethod | undefined {
  return typeof value === "string" && (PAYMENT_METHODS as readonly string[]).includes(value)
    ? (value as PaymentMethod)
    : undefined;
}

function text(form: FormData, name: string): string | undefined {
  const value = form.get(name);
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/** "Comment voulez-vous payer votre loyer ?" (BR-3, BR-4). */
export function parseChoice(form: FormData): Parsed<{ method: PaymentMethod; postdatedChequesVoluntary: boolean }> {
  const chosen = method(form.get("method"));
  if (!chosen) return { ok: false, reason: "method" };
  return { ok: true, body: { method: chosen, postdatedChequesVoluntary: form.get("postdated") === "on" } };
}

/** "Demander un autre mode de paiement" (BR-5): OTHER says what it is. */
export function parseRequest(form: FormData): Parsed<{ method: PaymentMethod; note?: string }> {
  const asked = method(form.get("method"));
  if (!asked) return { ok: false, reason: "method" };
  const note = text(form, "note");
  if (note && note.length > NOTE_MAX) return { ok: false, reason: "note" };
  if (asked === "OTHER" && !note) return { ok: false, reason: "note" };
  return { ok: true, body: note ? { method: asked, note } : { method: asked } };
}

/** The landlord's accepted methods (BR-1): at least one; OTHER names itself in 60 characters at most. */
export function parseAccepted(form: FormData): Parsed<{ methods: PaymentMethod[]; otherMethodLabel?: string }> {
  const methods = PAYMENT_METHODS.filter((one) => form.getAll("methods").includes(one));
  if (methods.length === 0) return { ok: false, reason: "methods" };
  if (!methods.includes("OTHER")) return { ok: true, body: { methods } };
  const label = text(form, "otherMethodLabel");
  if (!label || label.length > OTHER_LABEL_MAX) return { ok: false, reason: "otherLabel" };
  return { ok: true, body: { methods, otherMethodLabel: label } };
}

/** Accept, or decline with a reason (BR-5); a tenant's answer to a removal needs none (BR-8). */
export function parseDecision(form: FormData, reasonRequired: boolean): Parsed<{ accept: boolean; reason?: string }> {
  const accept = form.get("accept") === "true";
  const reason = text(form, "reason");
  if (reason && reason.length > NOTE_MAX) return { ok: false, reason: "reason" };
  if (!accept && reasonRequired && !reason) return { ok: false, reason: "reason" };
  return { ok: true, body: reason && !accept ? { accept, reason } : { accept } };
}

/** One method's instructions (BR-7), French and optionally English; both empty removes them. */
export function parseInstruction(form: FormData): Parsed<{ method: PaymentMethod; textFr?: string; textEn?: string }> {
  const which = method(form.get("method"));
  if (!which) return { ok: false, reason: "method" };
  const textFr = text(form, "textFr");
  const textEn = text(form, "textEn");
  if ((textFr?.length ?? 0) > TEXT_MAX || (textEn?.length ?? 0) > TEXT_MAX) return { ok: false, reason: "text" };
  return { ok: true, body: { method: which, ...(textFr ? { textFr } : {}), ...(textEn ? { textEn } : {}) } };
}

/** The pending requests first (the core's order), then the decided ones. */
export function pendingOf(requests: MethodRequest[]): MethodRequest[] {
  return requests.filter((one) => one.state === "PENDING");
}
