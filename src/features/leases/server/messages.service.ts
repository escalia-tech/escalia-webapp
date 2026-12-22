import "server-only";

import { downloadLink, tenantDownloadLink } from "@/features/portfolio/server/documents.service";
import { isSelfHelpBlocked } from "@/lib/self-help";
import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  isId,
  type MessageOutcome,
  type MessageThread,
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
): Promise<MessageThread | null> {
  const path = `/pages/${tenant ? "tenant/" : ""}leases/${encodeURIComponent(leaseId)}/messages`;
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

function outcomeOf(result: Awaited<ReturnType<typeof postBffAction>>): MessageOutcome {
  if (result.ok) return { status: "done" };
  return isSelfHelpBlocked(result.code)
    ? { status: "refused", message: result.message, selfHelp: true }
    : { status: "refused", message: result.message };
}

function route(verb: string, tenant: boolean, leaseId: string, messageId?: string): `/actions/${string}` {
  const name = tenant ? verb.replace("-", "-tenant-") : verb;
  return `/actions/${name}/${leaseId}${messageId ? `/${messageId}` : ""}` as `/actions/${string}`;
}

/** "Envoyer": a message in the thread of the lease. */
export async function sendMessage(
  leaseId: string,
  form: FormData,
  language: string,
  tenant: boolean,
): Promise<MessageOutcome> {
  if (!isId(leaseId)) return { status: "invalid", reason: "id" };
  const draft = parseDraft(form);
  if (!draft.ok) return { status: "invalid", reason: draft.reason };
  return outcomeOf(
    await postBffAction("lease.messages.send", route("send-message", tenant, leaseId), draft.body, language),
  );
}

/** The caller has read the thread. */
export async function markMessagesRead(leaseId: string, language: string, tenant: boolean): Promise<MessageOutcome> {
  if (!isId(leaseId)) return { status: "invalid", reason: "id" };
  return outcomeOf(await postBffAction("lease.messages.read", route("read-messages", tenant, leaseId), {}, language));
}

/** "Modifier": the author fixes a message within 5 minutes while no one has read it. */
export async function editMessage(
  leaseId: string,
  messageId: string,
  form: FormData,
  language: string,
  tenant: boolean,
): Promise<MessageOutcome> {
  if (!isId(leaseId) || !isId(messageId)) return { status: "invalid", reason: "id" };
  const draft = parseDraft(form);
  if (!draft.ok) return { status: "invalid", reason: draft.reason };
  return outcomeOf(
    await postBffAction("lease.messages.edit", route("edit-message", tenant, leaseId, messageId), draft.body, language),
  );
}

/** "Retirer": the author withdraws a message under the same conditions. */
export async function withdrawMessage(
  leaseId: string,
  messageId: string,
  language: string,
  tenant: boolean,
): Promise<MessageOutcome> {
  if (!isId(leaseId) || !isId(messageId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction("lease.messages.withdraw", route("withdraw-message", tenant, leaseId, messageId), {}, language),
  );
}

/**
 * "Exporter en PDF" (FR-COM-01 BR-8, AC-9): the thread becomes a PDF/A kept in the caller's documents, and the caller
 * gets a short-lived link to open it at once.
 */
export async function exportMessages(leaseId: string, language: string, tenant: boolean): Promise<MessageOutcome> {
  if (!isId(leaseId)) return { status: "invalid", reason: "id" };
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
): Promise<MessageOutcome> {
  if (!isId(leaseId) || !isId(messageId)) return { status: "invalid", reason: "id" };
  const parsed = parseReportReason(form);
  if (!parsed.ok) return { status: "invalid", reason: "reason" };
  return outcomeOf(
    await postBffAction(
      "lease.messages.report",
      route("report-message", tenant, leaseId, messageId),
      { reason: parsed.reason },
      language,
    ),
  );
}
