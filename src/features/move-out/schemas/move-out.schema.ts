import { z } from "zod";

import { dollarsToCents } from "@/features/leases/schemas/leases.schema";
import { PAYMENT_METHODS } from "@/features/leases/schemas/ledger.schema";

/** FR-TEN-07 BR-1: the forwarding address and the keys' note, at most (the core checks the same). */
export const ADDRESS_MAX = 300;
export const NOTE_MAX = 500;
export const KEYS_MAX = 99;

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const cause = z.enum([
  "NON_RENEWAL_BY_TENANT",
  "MUTUAL_TERMINATION",
  "STATUTORY_RESILIATION",
  "DEATH_OF_TENANT",
  "END_OF_LEASE",
  "ASSIGNMENT_REQUEST",
  "SUBLET_REQUEST",
  "NON_RENEWAL_BY_LANDLORD",
  "CO_TENANT_DEPARTURE",
  "TAL_DECISION",
  "RENEWAL",
]);
const role = z.enum(["TENANT", "OCCUPANT", "GUARANTOR"]);

const dates = z.object({
  opensOn: z.string(),
  endDate: z.string(),
  readOnlyFrom: z.string(),
  accessUntil: z.string(),
});

const keys = z.object({
  returnedOn: z.string(),
  count: z.number(),
  note: z.string().nullish(),
  recordedAt: z.string(),
  confirmedAt: z.string().nullish(),
});
export type KeysReturned = z.infer<typeof keys>;

const forwarding = z.object({
  address: z.string().nullish(),
  declined: z.boolean(),
  updatedAt: z.string(),
});
export type Forwarding = z.infer<typeof forwarding>;

/** `TenantMoveOut` of the core: "Mon départ". */
export const tenantMoveOutSchema = z.object({
  leaseId: z.string(),
  cause,
  dates,
  readOnly: z.boolean(),
  role,
  keys: keys.nullish(),
  forwarding: forwarding.nullish(),
});
export type TenantMoveOut = z.infer<typeof tenantMoveOutSchema>;

/** `LeaseMoveOut` of the core: the landlord's section of the lease. */
export const leaseMoveOutSchema = z.object({
  leaseId: z.string(),
  cause,
  dates,
  opened: z.boolean(),
  keys: keys.nullish(),
  people: z.array(z.object({ personId: z.string(), name: z.string(), role, forwarding: forwarding.nullish() })),
});
export type LeaseMoveOut = z.infer<typeof leaseMoveOutSchema>;

export type MoveOutProblem = "id" | "key" | "address" | "addressLong" | "date" | "count" | "amount" | "method" | "note";
export type MoveOutOutcome =
  | { status: "done" }
  | { status: "invalid"; reason: MoveOutProblem }
  | { status: "refused"; message: string | undefined };

export type Parse<T> = { ok: true; body: T } | { ok: false; reason: MoveOutProblem };

export function isId(value: string): boolean {
  return ID.test(value);
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** BR-1: an address, or "Je préfère ne pas la donner"; never both, never neither. */
export function parseForwarding(form: FormData): Parse<{ address: string | null; declined: boolean }> {
  const declined = form.get("declined") === "on";
  const address = text(form, "address");
  if (declined) return { ok: true, body: { address: null, declined: true } };
  if (!address) return { ok: false, reason: "address" };
  if (address.length > ADDRESS_MAX) return { ok: false, reason: "addressLong" };
  return { ok: true, body: { address, declined: false } };
}

/** BR-1 "Remise des clés": the day (not in the future, the core checks), how many, and a note. */
export function parseKeys(form: FormData): Parse<{ returnedOn: string; count: number; note: string | null }> {
  const returnedOn = text(form, "returnedOn");
  if (!DAY.test(returnedOn)) return { ok: false, reason: "date" };
  const raw = text(form, "count");
  const count = Number(raw);
  if (!raw || !Number.isInteger(count) || count < 0 || count > KEYS_MAX) return { ok: false, reason: "count" };
  const note = text(form, "note");
  if (note.length > NOTE_MAX) return { ok: false, reason: "note" };
  return { ok: true, body: { returnedOn, count, note: note || null } };
}

/** BR-1 "Solde final": what the ledger says, as the checklist states it. */
export type FinalBalance = { kind: "none" } | { kind: "due"; cents: number } | { kind: "credit"; cents: number };

export function finalBalance(balanceCents: number, creditCents: number): FinalBalance {
  if (balanceCents > 0) return { kind: "due", cents: balanceCents };
  if (creditCents > 0) return { kind: "credit", cents: creditCents };
  if (balanceCents < 0) return { kind: "credit", cents: -balanceCents };
  return { kind: "none" };
}

/** FR-TEN-07 AC-3: validates the amount and method used to record a credit refund. */
export function parseCreditRefund(form: FormData): Parse<{
  date: string;
  amountCents: number;
  method: (typeof PAYMENT_METHODS)[number];
  note: string | null;
}> {
  const date = text(form, "date");
  if (!DAY.test(date)) return { ok: false, reason: "date" };
  const amountCents = dollarsToCents(text(form, "amount"));
  if (amountCents === undefined || amountCents <= 0) return { ok: false, reason: "amount" };
  const method = text(form, "method");
  if (!PAYMENT_METHODS.includes(method as (typeof PAYMENT_METHODS)[number])) {
    return { ok: false, reason: "method" };
  }
  const note = text(form, "note");
  if (note.length > NOTE_MAX) return { ok: false, reason: "note" };
  return {
    ok: true,
    body: { date, amountCents, method: method as (typeof PAYMENT_METHODS)[number], note: note || null },
  };
}
