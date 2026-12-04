import { z } from "zod";

/** Limits of the core (`LetterDraft`): the core checks them again, this only spares a round trip. */
export const SUBJECT_MAX = 120;
export const BODY_MAX = 5000;
export const ADDRESS_MAX = 300;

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

export const letterListSchema = z.object({
  letters: z.array(letterSchema),
  defaultMailingAddress: z.string().nullish(),
});
export type LetterList = z.infer<typeof letterListSchema>;

export type LetterProblem = "subject" | "body" | "recipients" | "address" | "id";

export interface LetterDraft {
  subject: string;
  body: string;
  recipientIds: string[];
  mailingAddress?: string;
}

export type DraftParse = { ok: true; body: LetterDraft } | { ok: false; reason: LetterProblem };

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Reads the letter form: a subject, a body and at least one recipient (FR-DOC-03 BR-8). */
export function parseDraft(form: FormData): DraftParse {
  const subject = text(form, "subject");
  if (!subject || subject.length > SUBJECT_MAX) return { ok: false, reason: "subject" };
  const body = text(form, "body");
  if (!body || body.length > BODY_MAX) return { ok: false, reason: "body" };
  const recipientIds = form.getAll("recipient").filter((one): one is string => typeof one === "string");
  if (recipientIds.length === 0 || !recipientIds.every((one) => ID.test(one))) {
    return { ok: false, reason: "recipients" };
  }
  const mailingAddress = text(form, "mailingAddress");
  if (mailingAddress.length > ADDRESS_MAX) return { ok: false, reason: "address" };
  return { ok: true, body: { subject, body, recipientIds, ...(mailingAddress ? { mailingAddress } : {}) } };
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
