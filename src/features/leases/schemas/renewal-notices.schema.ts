import { z } from "zod";

import { dollarsToCents, dollarsToCentsOrZero } from "./leases.schema";

/** FR-REN-04: the life of a notice of modification of the lease, as the core keeps it. */
export const NOTICE_STATES = [
  "DRAFT",
  "SIGNING",
  "SIGNED",
  "SENT",
  "DELIVERED",
  "ANSWERED",
  "DEEMED_ACCEPTED",
  "WITHDRAWN",
] as const;
export const ANSWERS = ["ACCEPT", "REFUSE", "LEAVE"] as const;
export const OUTCOMES = [
  "ACCEPTED",
  "DEEMED_ACCEPTED",
  "REFUSED",
  "LEAVING",
  "CONFLICTING_ANSWERS",
  "NO_RENT_CHANGE_LATE_NOTICE",
] as const;
/** Ways to prove receipt outside Escalia; the in-app receipt is the tenant's own confirmation. */
export const PROOF_METHODS = ["REGISTERED_MAIL", "BAILIFF", "HAND_DELIVERY"] as const;
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;

export type NoticeAnswer = (typeof ANSWERS)[number];

const answer = z.enum(ANSWERS);

const recipientSchema = z.object({
  personId: z.string(),
  legalName: z.string(),
  deliveryMethod: z.enum(["ESCALIA", ...PROOF_METHODS]).nullish(),
  receivedOn: z.string().nullish(),
  replyDeadline: z.string().nullish(),
  answer: answer.nullish(),
  answeredOn: z.string().nullish(),
  answerChannel: z.enum(["APP", "PAPER"]).nullish(),
  answerDocumentId: z.string().nullish(),
});
export type NoticeRecipient = z.infer<typeof recipientSchema>;

export const modificationNoticeSchema = z.object({
  id: z.string(),
  number: z.string(),
  leaseId: z.string(),
  state: z.enum(NOTICE_STATES),
  targetSendDate: z.string(),
  renewalEffectiveDate: z.string(),
  currentRentCents: z.number().int(),
  newRentCents: z.number().int(),
  increaseCents: z.number().int(),
  servicesPartIncreaseCents: z.number().int().nullish(),
  rentSource: z.enum(["CALCULATION", "OVERRIDE"]),
  aboveCalculation: z.boolean().nullish(),
  windowStatus: z.enum(["VALID", "LATE_RENEWED_AS_IS"]),
  documentId: z.string(),
  signingRequestId: z.string().nullish(),
  sentAt: z.string().nullish(),
  recipients: z.array(recipientSchema),
  outcome: z.enum(OUTCOMES).nullish(),
  replyDeadline: z.string().nullish(),
  talApplicationDeadline: z.string().nullish(),
  packVersion: z.string(),
});
export type ModificationNotice = z.infer<typeof modificationNoticeSchema>;

export const modificationNoticeListSchema = z.object({ items: z.array(modificationNoticeSchema) });

export const tenantNoticeSchema = z.object({
  id: z.string(),
  number: z.string(),
  leaseId: z.string(),
  landlordName: z.string(),
  unitAddress: z.string(),
  renewalEffectiveDate: z.string(),
  currentRentCents: z.number().int(),
  newRentCents: z.number().int(),
  increaseCents: z.number().int(),
  increasePercentage: z.string().nullish(),
  servicesPartIncreaseCents: z.number().int().nullish(),
  documentId: z.string(),
  receiptConfirmed: z.boolean(),
  receivedOn: z.string().nullish(),
  replyDeadline: z.string().nullish(),
  answer: answer.nullish(),
  answeredOn: z.string().nullish(),
  pendingAnswer: answer.nullish(),
  answerSigningRequestId: z.string().nullish(),
  withdrawn: z.boolean().nullish(),
});
export type TenantNotice = z.infer<typeof tenantNoticeSchema>;
/** FR-TEN-01 AC-5: the notices the tenant still has to answer, nearest deadline first (the core's order). */
export const tenantNoticesToAnswerSchema = z.object({ items: z.array(tenantNoticeSchema) });

/** The form fields the panel can name when it refuses a value before asking the core. */
export const INVALID_FIELDS = [
  "leaseId",
  "noticeId",
  "calculationId",
  "leases",
  "name",
  "drawing",
  "consent",
  "targetSendDate",
  "newRent",
  "servicesPart",
  "acknowledgeDisclaimer",
  "recipientId",
  "method",
  "answer",
  "reference",
  "date",
  "file",
] as const;

/** What the landlord's panel and actions report back to the screen. */
/** What the building's batch reports back: the notices as they now stand. */
export type BatchOutcome =
  | { status: "done"; notices: ModificationNotice[] }
  | { status: "invalid"; field: string }
  | { status: "refused"; message: string | undefined; nameVariation?: boolean };

export type NoticeOutcome =
  | { status: "done"; notice?: ModificationNotice; signHere?: string }
  | { status: "invalid"; field: string }
  | { status: "refused"; message: string | undefined };

/** A notice of modification is for a lease in force: signed, running, or imported as signed. */
export function renewable(status: string): boolean {
  return status === "SIGNED" || status === "ACTIVE" || status === "RECORDED";
}

/** The notice the lease is working on: the latest one not withdrawn, else none (one active notice per lease). */
export function currentNotice(items: ModificationNotice[]): ModificationNotice | undefined {
  return items.find((one) => one.state !== "WITHDRAWN");
}

/**
 * Whether the lease can take a new notice: none in progress. A withdrawn or settled notice leaves room for the next
 * one; the core still refuses a second notice for the same renewal date.
 */
export function canPrepare(items: ModificationNotice[]): boolean {
  return items.every((one) => one.state === "WITHDRAWN" || Boolean(one.outcome));
}

/** A notice can be withdrawn until a tenant answers and before it is settled (BR-9). */
export function canWithdraw(notice: ModificationNotice): boolean {
  if (notice.outcome || ["WITHDRAWN", "ANSWERED", "DEEMED_ACCEPTED"].includes(notice.state)) return false;
  return notice.recipients.every((one) => !one.answer);
}

/** Tenants still without a proven receipt, once the notice is sent. */
export function awaitingReceipt(notice: ModificationNotice): NoticeRecipient[] {
  if (!notice.sentAt || notice.outcome) return [];
  return notice.recipients.filter((one) => !one.receivedOn);
}

/** Tenants who received the notice and have not answered: the landlord may record a paper answer for them. */
export function awaitingAnswer(notice: ModificationNotice): NoticeRecipient[] {
  if (!notice.sentAt || notice.outcome) return [];
  return notice.recipients.filter((one) => one.receivedOn && !one.answer);
}

/** The increase as the TAL shows it: a percentage of the current rent, two decimals. */
export function increasePercent(increaseCents: number, currentCents: number): string | undefined {
  if (currentCents <= 0) return undefined;
  return ((increaseCents * 100) / currentCents).toFixed(2);
}

export interface PreparationBody {
  targetSendDate: string;
  acknowledgeDisclaimer: true;
  items: {
    leaseId: string;
    newRentCents: number;
    servicesPartIncreaseCents?: number;
    calculationId?: string;
    acknowledgeLate: boolean;
    acknowledgeAboveCalculation: boolean;
  }[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** How many signing requests one batch signature covers (FR-DOC-02 BR-12). */
export const SIGN_BATCH_SIZE = 20;

/** The ids in groups the core accepts in one call, in order. */
export function inBatches<T>(items: T[], size = SIGN_BATCH_SIZE): T[][] {
  const batches: T[][] = [];
  for (let start = 0; start < items.length; start += size) batches.push(items.slice(start, start + size));
  return batches;
}

/** A saved FR-REN-02 calculation as the lease's form offers it: its cycle, its date and the unit's new rent. */
export interface CalculationChoice {
  id: string;
  cycle: string;
  createdAt: string;
  newRentCents: number;
}

/** The saved calculations that propose a new rent for the unit, newest first as the core lists them. */
export function calculationChoices(
  saved: {
    id: string;
    createdAt: string;
    result: { cycle: string; units: { unitId: string; proposal?: { newRentCents: number } | null }[] };
  }[],
  unitId: string,
): CalculationChoice[] {
  return saved.flatMap((one) => {
    const proposal = one.result.units.find((unit) => unit.unitId === unitId)?.proposal;
    return proposal
      ? [{ id: one.id, cycle: one.result.cycle, createdAt: one.createdAt, newRentCents: proposal.newRentCents }]
      : [];
  });
}

/** The landlord's form: one lease, its new rent, the date it will be sent and the disclaimer (BR-4). */
export function parsePreparation(
  leaseId: string,
  form: FormData,
): { ok: true; body: PreparationBody } | { ok: false; field: string } {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const targetSendDate = text("targetSendDate");
  if (!DATE.test(targetSendDate)) return { ok: false, field: "targetSendDate" };
  const newRentCents = dollarsToCents(text("newRent"));
  if (newRentCents === undefined) return { ok: false, field: "newRent" };
  const services = text("servicesPart");
  const servicesPartIncreaseCents = services ? dollarsToCentsOrZero(services) : undefined;
  if (services && servicesPartIncreaseCents === undefined) return { ok: false, field: "servicesPart" };
  const calculationId = text("calculationId");
  if (calculationId && !UUID.test(calculationId)) return { ok: false, field: "calculationId" };
  if (form.get("acknowledgeDisclaimer") !== "on") return { ok: false, field: "acknowledgeDisclaimer" };
  return {
    ok: true,
    body: {
      targetSendDate,
      acknowledgeDisclaimer: true,
      items: [
        {
          leaseId,
          newRentCents,
          ...(servicesPartIncreaseCents === undefined ? {} : { servicesPartIncreaseCents }),
          ...(calculationId ? { calculationId } : {}),
          acknowledgeLate: form.get("acknowledgeLate") === "on",
          acknowledgeAboveCalculation: form.get("acknowledgeAboveCalculation") === "on",
        },
      ],
    },
  };
}

/**
 * The building's batch (BR-4): the leases ticked in a saved calculation, each with its new rent, one send date and
 * one set of acknowledgements for all. The core refuses leases of another building.
 */
export function parseBatchPreparation(
  calculationId: string,
  form: FormData,
): { ok: true; body: PreparationBody } | { ok: false; field: string } {
  if (!UUID.test(calculationId)) return { ok: false, field: "calculationId" };
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const targetSendDate = text("targetSendDate");
  if (!DATE.test(targetSendDate)) return { ok: false, field: "targetSendDate" };
  const leaseIds = form.getAll("lease").filter((value): value is string => typeof value === "string");
  if (leaseIds.length === 0 || leaseIds.some((leaseId) => !UUID.test(leaseId))) return { ok: false, field: "leases" };
  const items: PreparationBody["items"] = [];
  for (const leaseId of leaseIds) {
    const newRentCents = dollarsToCents(text(`newRent.${leaseId}`));
    if (newRentCents === undefined) return { ok: false, field: "newRent" };
    items.push({
      leaseId,
      newRentCents,
      calculationId,
      acknowledgeLate: form.get("acknowledgeLate") === "on",
      acknowledgeAboveCalculation: form.get("acknowledgeAboveCalculation") === "on",
    });
  }
  if (form.get("acknowledgeDisclaimer") !== "on") return { ok: false, field: "acknowledgeDisclaimer" };
  return { ok: true, body: { targetSendDate, acknowledgeDisclaimer: true, items } };
}

export type ProofFields = { recipientId: string; reference: string; date: string; file: File; choice: string };

/** A proof of receipt or a scanned paper answer: who, when, and a file of at most 5 MB. */
export function parseProof(
  form: FormData,
  kind: "delivery" | "answer",
): { ok: true; fields: ProofFields } | { ok: false; field: string } {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const recipientId = text("recipientId");
  if (!recipientId) return { ok: false, field: "recipientId" };
  const choice = text(kind === "delivery" ? "method" : "answer");
  const allowed: readonly string[] = kind === "delivery" ? PROOF_METHODS : ANSWERS;
  if (!allowed.includes(choice)) return { ok: false, field: kind === "delivery" ? "method" : "answer" };
  const reference = text("reference");
  if (kind === "delivery" && (!reference || reference.length > 120)) return { ok: false, field: "reference" };
  const date = text("date");
  if (!DATE.test(date)) return { ok: false, field: "date" };
  const file = form.get("file");
  if (!(file instanceof File) || file.size < 1 || file.size > MAX_PROOF_BYTES || !file.name || file.name.length > 255) {
    return { ok: false, field: "file" };
  }
  return { ok: true, fields: { recipientId, reference, date, file, choice } };
}
