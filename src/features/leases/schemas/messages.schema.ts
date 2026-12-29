import { z } from "zod";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const BODY_MAX = 5000;

const readerSchema = z.object({ personId: z.string(), name: z.string(), readAt: z.string() });

export const messageSchema = z.object({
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
  attachments: z
    .array(
      z.object({
        documentId: z.string(),
        name: z.string(),
        mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]),
        sizeBytes: z.number().int().positive(),
        sha256: z.string().length(64),
        downloadUrl: z.string().url(),
      }),
    )
    .max(5)
    .optional(),
});
export type LeaseMessage = z.infer<typeof messageSchema>;
export const messageAttachmentSchema = messageSchema.shape.attachments.unwrap().element;
export type MessageAttachment = z.infer<typeof messageAttachmentSchema>;

/** `MessageThread` of the core (FR-COM-01): the messages of a lease, oldest first. */
export const messageThreadSchema = z.object({
  leaseId: z.string().optional(),
  // A lease has no thread id before its first message; an older core sent it as null.
  threadId: z
    .string()
    .nullish()
    .transform((value) => value ?? undefined),
  readOnly: z.boolean(),
  unreadCount: z.number(),
  messages: z.array(messageSchema),
});
export type MessageThread = z.infer<typeof messageThreadSchema>;

/** A failed or unavailable thread contributes no messages to the evidence pack. */
export function messagesFromThread(thread: MessageThread | null): LeaseMessage[] {
  return thread?.messages ?? [];
}

export type MessageProblem = "body" | "id" | "reason" | "attachments";

export const REPORT_REASON_MAX = 500;

export type MessageOutcome =
  | { status: "done" }
  | { status: "link"; url: string }
  | { status: "download"; bytes: number[]; filename: string }
  | { status: "invalid"; reason: MessageProblem }
  | { status: "refused"; message: string | undefined; selfHelp?: true };

export type DraftParse =
  | { ok: true; body: { body: string; attachmentDocumentIds?: string[] } }
  | { ok: false; reason: MessageProblem };

/** Reads what was typed: 1 to 5,000 characters once stripped (FR-COM-01 BR-2). */
export function parseDraft(form: FormData): DraftParse {
  const text = form.get("body");
  if (typeof text !== "string") return { ok: false, reason: "body" };
  const body = text.trim();
  const attachmentDocumentIds = form.getAll("attachmentDocumentIds");
  if (body.length === 0 || body.length > BODY_MAX) return { ok: false, reason: "body" };
  if (
    attachmentDocumentIds.length > 5 ||
    attachmentDocumentIds.some((value) => typeof value !== "string" || !isId(value))
  )
    return { ok: false, reason: "attachments" };
  return {
    ok: true,
    body: {
      body,
      ...(attachmentDocumentIds.length > 0 ? { attachmentDocumentIds: attachmentDocumentIds as string[] } : {}),
    },
  };
}

export function isId(value: string): boolean {
  return ID.test(value);
}

/** The translation key (under `leases.messages.problems`) of what went wrong, or undefined when nothing did. */
export function messageProblem(outcome: MessageOutcome): string | undefined {
  if (outcome.status === "done" || outcome.status === "link" || outcome.status === "download") return undefined;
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
