"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { MessageOutcome, MessageThread } from "../schemas/messages.schema";
import {
  createGeneralThread,
  editMessage,
  exportMessages,
  fetchMessageThread,
  fetchThreadConversation,
  markMessagesRead,
  reportMessage,
  sendMessage,
  uploadThreadAttachment,
  withdrawMessage,
} from "./messages.service";

const LANDLORD_PAGE = appPage("/leases/[leaseId]");
const TENANT_PAGE = appPage("/tenant/[leaseId]");

function refresh(outcome: MessageOutcome, tenant: boolean): MessageOutcome {
  if (outcome.status === "done") revalidatePath(tenant ? TENANT_PAGE : LANDLORD_PAGE, "page");
  return outcome;
}

export async function sendMessageAction(
  leaseId: string,
  tenant: boolean,
  form: FormData,
  threadId = false,
): Promise<MessageOutcome> {
  return refresh(await sendMessage(leaseId, form, await getLocale(), tenant, threadId), tenant);
}

export async function markMessagesReadAction(
  leaseId: string,
  tenant: boolean,
  threadId = false,
): Promise<MessageOutcome> {
  return refresh(await markMessagesRead(leaseId, await getLocale(), tenant, threadId), tenant);
}

export async function editMessageAction(
  leaseId: string,
  messageId: string,
  tenant: boolean,
  form: FormData,
  threadId = false,
): Promise<MessageOutcome> {
  return refresh(await editMessage(leaseId, messageId, form, await getLocale(), tenant, threadId), tenant);
}

export async function withdrawMessageAction(
  leaseId: string,
  messageId: string,
  tenant: boolean,
  threadId = false,
): Promise<MessageOutcome> {
  return refresh(await withdrawMessage(leaseId, messageId, await getLocale(), tenant, threadId), tenant);
}

/** The thread as a PDF/A, kept in the documents; the page is not revalidated since the thread did not change. */
export async function exportMessagesAction(
  leaseId: string,
  tenant: boolean,
  threadId = false,
): Promise<MessageOutcome> {
  return exportMessages(leaseId, await getLocale(), tenant, threadId);
}

export async function reportMessageAction(
  leaseId: string,
  messageId: string,
  tenant: boolean,
  form: FormData,
  threadId = false,
): Promise<MessageOutcome> {
  return refresh(await reportMessage(leaseId, messageId, form, await getLocale(), tenant, threadId), tenant);
}

/** Returns only messages matching the caller's accent-insensitive conversation query. */
export async function searchMessagesAction(
  leaseId: string,
  tenant: boolean,
  query: string,
  threadId = false,
): Promise<MessageThread | null> {
  if (query.trim().length > 200) return null;
  return threadId
    ? fetchThreadConversation(leaseId, await getLocale(), tenant, query)
    : fetchMessageThread(leaseId, await getLocale(), tenant, query);
}

export async function uploadThreadAttachmentAction(threadId: string, tenant: boolean, form: FormData) {
  return uploadThreadAttachment(threadId, form, await getLocale(), tenant);
}

/** Starts a general landlord-to-tenant conversation from the lease page. */
export async function createGeneralThreadAction(leaseId: string, form: FormData) {
  const subject = form.get("subject");
  if (typeof subject !== "string") return { status: "invalid" as const };
  const tenantIds = form.getAll("tenantIds").filter((value): value is string => typeof value === "string");
  const outcome = await createGeneralThread(leaseId, subject, tenantIds, await getLocale());
  if (outcome.status === "created") revalidatePath(LANDLORD_PAGE, "page");
  return outcome;
}
