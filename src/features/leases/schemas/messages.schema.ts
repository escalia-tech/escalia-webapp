import { z } from "zod";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const BODY_MAX = 5000;

const readerSchema = z.object({ personId: z.string(), name: z.string(), readAt: z.string() });

const messageSchema = z.object({
  id: z.string(),
  authorId: z.string(),
  authorName: z.string(),
  authorSide: z.enum(["LANDLORD", "TENANT"]),
  body: z.string().nullish(),
  createdAt: z.string(),
  editedAt: z.string().nullish(),
  withdrawn: z.boolean(),
  mine: z.boolean(),
  editable: z.boolean(),
  readBy: z.array(readerSchema),
  reportedByMe: z.boolean().nullish(),
});
export type LeaseMessage = z.infer<typeof messageSchema>;

/** `MessageThread` of the core (FR-COM-01): the messages of a lease, oldest first. */
export const messageThreadSchema = z.object({
  leaseId: z.string().optional(),
  threadId: z.string().optional(),
  readOnly: z.boolean(),
  unreadCount: z.number(),
  messages: z.array(messageSchema),
});
export type MessageThread = z.infer<typeof messageThreadSchema>;

/** A failed or unavailable thread contributes no messages to the evidence pack. */
export function messagesFromThread(thread: MessageThread | null): LeaseMessage[] {
  return thread?.messages ?? [];
}

export type MessageProblem = "body" | "id" | "reason";

export const REPORT_REASON_MAX = 500;

export type MessageOutcome =
  | { status: "done" }
  | { status: "link"; url: string }
  | { status: "invalid"; reason: MessageProblem }
  | { status: "refused"; message: string | undefined; selfHelp?: true };

export type DraftParse = { ok: true; body: { body: string } } | { ok: false; reason: MessageProblem };

/** Reads what was typed: 1 to 5,000 characters once stripped (FR-COM-01 BR-2). */
export function parseDraft(form: FormData): DraftParse {
  const text = form.get("body");
  if (typeof text !== "string") return { ok: false, reason: "body" };
  const body = text.trim();
  if (body.length === 0 || body.length > BODY_MAX) return { ok: false, reason: "body" };
  return { ok: true, body: { body } };
}

export function isId(value: string): boolean {
  return ID.test(value);
}

/** The translation key (under `leases.messages.problems`) of what went wrong, or undefined when nothing did. */
export function messageProblem(outcome: MessageOutcome): string | undefined {
  if (outcome.status === "done" || outcome.status === "link") return undefined;
  if (outcome.status === "invalid") return outcome.reason;
  return outcome.selfHelp ? "selfHelp" : "refused";
}

/** BR-10: the optional reason of a report, 500 characters at most once stripped; empty means none. */
export function parseReportReason(form: FormData): { ok: true; reason: string | null } | { ok: false } {
  const raw = form.get("reason");
  const reason = typeof raw === "string" ? raw.trim() : "";
  if (reason.length > REPORT_REASON_MAX) return { ok: false };
  return { ok: true, reason: reason || null };
}
