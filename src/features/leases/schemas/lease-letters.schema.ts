import { z } from "zod";

/** Limits of the core (`LetterDraft`): the core checks them again, this only spares a round trip. */
export const SUBJECT_MAX = 120;
export const BODY_MAX = 5000;
export const ADDRESS_LINES = 4;
export const ADDRESS_LINE_MAX = 120;

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** One letter sent to the parties of a lease (`Letter` of the core). */
export const letterSchema = z.object({
  id: z.string(),
  leaseId: z.string(),
  subject: z.string(),
  body: z.string(),
  recipientIds: z.array(z.string()),
  documentId: z.string(),
  sentAt: z.string(),
});
export type Letter = z.infer<typeof letterSchema>;

/** `defaultSenderAddress`: the address proposed for a new letter (the building's for now), one line each. */
export const letterListSchema = z.object({
  letters: z.array(letterSchema),
  defaultSenderAddress: z.array(z.string()).optional(),
});
export type LetterList = z.infer<typeof letterListSchema>;

export type LetterProblem = "subject" | "body" | "recipients" | "address" | "id";

export interface LetterDraft {
  subject: string;
  body: string;
  recipientIds: string[];
  /** The landlord's mailing address on the letter; absent, the core prints the default it proposed. */
  senderAddress?: string[];
}

export type DraftParse = { ok: true; body: LetterDraft } | { ok: false; reason: LetterProblem };

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Reads the letter form: a subject, a body, at least one recipient and the sender's address (FR-DOC-03 BR-8). */
export function parseDraft(form: FormData): DraftParse {
  const subject = text(form, "subject");
  if (!subject || subject.length > SUBJECT_MAX) return { ok: false, reason: "subject" };
  const body = text(form, "body");
  if (!body || body.length > BODY_MAX) return { ok: false, reason: "body" };
  const recipientIds = form.getAll("recipient").filter((one): one is string => typeof one === "string");
  if (recipientIds.length === 0 || !recipientIds.every((one) => ID.test(one))) {
    return { ok: false, reason: "recipients" };
  }
  const senderAddress = text(form, "senderAddress")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (senderAddress.length > ADDRESS_LINES || senderAddress.some((line) => line.length > ADDRESS_LINE_MAX)) {
    return { ok: false, reason: "address" };
  }
  return {
    ok: true,
    body: senderAddress.length > 0 ? { subject, body, recipientIds, senderAddress } : { subject, body, recipientIds },
  };
}

export type LetterOutcome =
  | { status: "done" }
  | { status: "invalid"; reason: LetterProblem }
  | { status: "refused"; message: string | undefined };

/** The translation key (under `leases.letters.problems`) of what went wrong, or undefined when nothing did. */
export function letterProblem(outcome: LetterOutcome): string | undefined {
  if (outcome.status === "done") return undefined;
  return outcome.status === "invalid" ? outcome.reason : "refused";
}
