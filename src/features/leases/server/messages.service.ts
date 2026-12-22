import "server-only";

import { downloadLink, tenantDownloadLink } from "@/features/portfolio/server/documents.service";
import { isSelfHelpBlocked } from "@/lib/self-help";
import { fetchBffPage, postBffAction, postBffDownloadAction } from "@/server/bff-pages/client";

import {
  isId,
  type MessageAttachment,
  type MessageOutcome,
  type MessageThread,
  messageAttachmentSchema,
  messageThreadSchema,
  parseDraft,
  parseReportReason,
} from "../schemas/messages.schema";

/** The messages are a card of the lease: when they cannot be read the rest of the page still shows (null). */
export async function fetchMessageThread(
  leaseId: string,
  language: string,
  tenant = false,
  query?: string,
  threadId = false,
): Promise<MessageThread | null> {
  const path = threadId
    ? `/pages/${tenant ? "tenant/" : ""}threads/${encodeURIComponent(leaseId)}/messages`
    : `/pages/${tenant ? "tenant/" : ""}leases/${encodeURIComponent(leaseId)}/messages`;
  try {
    return await fetchBffPage(
      tenant ? "tenant.messages" : "lease.messages",
      path as `/pages/${string}`,
      messageThreadSchema,
      { language, query: query?.trim() ? { q: query.trim() } : undefined },
    );
  } catch {
    return null;
  }
}

/** Fetches a participant-scoped conversation by thread id, independent of its lease or feature type. */
export async function fetchThreadConversation(
  threadId: string,
  language: string,
  tenant = false,
  query?: string,
): Promise<MessageThread | null> {
  if (!isId(threadId)) return null;
  const path = `/pages/${tenant ? "tenant/" : ""}threads/${encodeURIComponent(threadId)}/messages`;
  try {
    return await fetchBffPage(
      tenant ? "tenant.messages" : "lease.messages",
      path as `/pages/${string}`,
      messageThreadSchema,
      { language, query: query?.trim() ? { q: query.trim() } : undefined },
    );
  } catch {
    return null;
  }
}

export type GeneralThreadOutcome = { status: "created"; threadId: string } | { status: "invalid" | "refused" };

/** Creates a landlord conversation for the selected lease tenants (FR-COM-01 I1). */
export async function createGeneralThread(
  leaseId: string,
  subject: string,
  tenantIds: string[],
  language: string,
): Promise<GeneralThreadOutcome> {
  const normalizedSubject = subject.trim();
  if (
    !isId(leaseId) ||
    normalizedSubject.length < 1 ||
    normalizedSubject.length > 120 ||
    tenantIds.length < 1 ||
    tenantIds.some((id) => !isId(id)) ||
    new Set(tenantIds).size !== tenantIds.length
  )
    return { status: "invalid" };
  const result = await postBffAction(
    "lease.messages.create-general-thread",
    `/actions/leases/${leaseId}/threads`,
    { subject: normalizedSubject, tenantIds },
    language,
  );
  if (!result.ok) return { status: "refused" };
  const threadId = (result.body as { id?: unknown } | undefined)?.id;
  return typeof threadId === "string" && isId(threadId) ? { status: "created", threadId } : { status: "refused" };
}

function outcomeOf(result: Awaited<ReturnType<typeof postBffAction>>): MessageOutcome {
  if (result.ok) return { status: "done" };
  return isSelfHelpBlocked(result.code)
    ? { status: "refused", message: result.message, selfHelp: true }
    : { status: "refused", message: result.message };
}

function route(
  verb: string,
  tenant: boolean,
  leaseId: string,
  messageId?: string,
  threadId = false,
): `/actions/${string}` {
  if (threadId) {
    const prefix = tenant ? "/actions/tenant/threads/" : "/actions/threads/";
    if (verb === "send-message") return `${prefix}${leaseId}/messages` as `/actions/${string}`;
    if (verb === "read-messages") return `${prefix}${leaseId}/read` as `/actions/${string}`;
    let action = "report";
    if (verb === "edit-message") action = "edit";
    else if (verb === "withdraw-message") action = "withdraw";
    return `${prefix}${leaseId}/messages/${messageId}/${action}` as `/actions/${string}`;
  }
  const name = tenant ? verb.replace("-", "-tenant-") : verb;
  return `/actions/${name}/${leaseId}${messageId ? `/${messageId}` : ""}` as `/actions/${string}`;
}

/** Uploads one finished participant-visible correspondence document before it is attached to a message. */
export async function uploadThreadAttachment(
  threadId: string,
  form: FormData,
  language: string,
  tenant: boolean,
): Promise<MessageAttachment | null> {
  if (!isId(threadId)) return null;
  const file = form.get("file");
  if (!(file instanceof File) || file.size <= 0 || file.size > 10 * 1024 * 1024) return null;
  if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) return null;
  const multipart = new FormData();
  multipart.append("file", file, file.name);
  const prefix = tenant ? "/actions/tenant/threads/" : "/actions/threads/";
  const result = await postBffAction(
    "lease.messages.upload-attachment",
    `${prefix}${threadId}/attachments` as `/actions/${string}`,
    multipart,
    language,
  );
  if (!result.ok) return null;
  const attachment = messageAttachmentSchema.safeParse(result.body);
  return attachment.success ? attachment.data : null;
}

/** "Envoyer": a message in the thread of the lease. */
export async function sendMessage(
  leaseId: string,
  form: FormData,
  language: string,
  tenant: boolean,
  threadId = false,
): Promise<MessageOutcome> {
  if (!isId(leaseId)) return { status: "invalid", reason: "id" };
  const draft = parseDraft(form);
  if (!draft.ok) return { status: "invalid", reason: draft.reason };
  return outcomeOf(
    await postBffAction(
      "lease.messages.send",
      route("send-message", tenant, leaseId, undefined, threadId),
      draft.body,
      language,
    ),
  );
}

/** The caller has read the thread. */
export async function markMessagesRead(
  leaseId: string,
  language: string,
  tenant: boolean,
  threadId = false,
): Promise<MessageOutcome> {
  if (!isId(leaseId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction(
      "lease.messages.read",
      route("read-messages", tenant, leaseId, undefined, threadId),
      {},
      language,
    ),
  );
}

/** "Modifier": the author fixes a message within 5 minutes while no one has read it. */
export async function editMessage(
  leaseId: string,
  messageId: string,
  form: FormData,
  language: string,
  tenant: boolean,
  threadId = false,
): Promise<MessageOutcome> {
  if (!isId(leaseId) || !isId(messageId)) return { status: "invalid", reason: "id" };
  const draft = parseDraft(form);
  if (!draft.ok) return { status: "invalid", reason: draft.reason };
  return outcomeOf(
    await postBffAction(
      "lease.messages.edit",
      route("edit-message", tenant, leaseId, messageId, threadId),
      draft.body,
      language,
    ),
  );
}

/** "Retirer": the author withdraws a message under the same conditions. */
export async function withdrawMessage(
  leaseId: string,
  messageId: string,
  language: string,
  tenant: boolean,
  threadId = false,
): Promise<MessageOutcome> {
  if (!isId(leaseId) || !isId(messageId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction(
      "lease.messages.withdraw",
      route("withdraw-message", tenant, leaseId, messageId, threadId),
      {},
      language,
    ),
  );
}

/**
 * "Exporter en PDF" (FR-COM-01 BR-8, AC-9): the thread becomes a PDF/A kept in the caller's documents, and the caller
 * gets a short-lived link to open it at once.
 */
export async function exportMessages(
  leaseId: string,
  language: string,
  tenant: boolean,
  threadId = false,
): Promise<MessageOutcome> {
  if (!isId(leaseId)) return { status: "invalid", reason: "id" };
  if (threadId) {
    const prefix = tenant ? "/actions/tenant/threads/" : "/actions/threads/";
    const file = await postBffDownloadAction(
      "lease.messages.export-thread",
      `${prefix}${leaseId}/export` as `/actions/${string}`,
      {},
      language,
    );
    return { status: "download", bytes: Array.from(file.bytes), filename: file.filename };
  }
  const result = await postBffAction("lease.messages.export", route("export-messages", tenant, leaseId), {}, language);
  if (!result.ok) return outcomeOf(result);
  const documentId = (result.body as { documentId?: unknown } | undefined)?.documentId;
  if (typeof documentId !== "string" || !isId(documentId)) return { status: "refused", message: undefined };
  const link = tenant
    ? await tenantDownloadLink(leaseId, documentId, language)
    : await downloadLink(documentId, language);
  return link.status === "link" ? { status: "link", url: link.url } : { status: "done" };
}

/** "Signaler ce message" (FR-COM-01 BR-10): someone else's message goes to Escalia support, with an optional reason. */
export async function reportMessage(
  leaseId: string,
  messageId: string,
  form: FormData,
  language: string,
  tenant: boolean,
  threadId = false,
): Promise<MessageOutcome> {
  if (!isId(leaseId) || !isId(messageId)) return { status: "invalid", reason: "id" };
  const parsed = parseReportReason(form);
  if (!parsed.ok) return { status: "invalid", reason: "reason" };
  return outcomeOf(
    await postBffAction(
      "lease.messages.report",
      route("report-message", tenant, leaseId, messageId, threadId),
      { reason: parsed.reason },
      language,
    ),
  );
}
