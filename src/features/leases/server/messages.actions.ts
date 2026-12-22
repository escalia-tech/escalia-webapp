"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { MessageOutcome, MessageThread } from "../schemas/messages.schema";
import {
  editMessage,
  exportMessages,
  fetchMessageThread,
  markMessagesRead,
  reportMessage,
  sendMessage,
  withdrawMessage,
} from "./messages.service";

const LANDLORD_PAGE = appPage("/leases/[leaseId]");
const TENANT_PAGE = appPage("/tenant/[leaseId]");

function refresh(outcome: MessageOutcome, tenant: boolean): MessageOutcome {
  if (outcome.status === "done") revalidatePath(tenant ? TENANT_PAGE : LANDLORD_PAGE, "page");
  return outcome;
}

export async function sendMessageAction(leaseId: string, tenant: boolean, form: FormData): Promise<MessageOutcome> {
  return refresh(await sendMessage(leaseId, form, await getLocale(), tenant), tenant);
}

export async function markMessagesReadAction(leaseId: string, tenant: boolean): Promise<MessageOutcome> {
  return refresh(await markMessagesRead(leaseId, await getLocale(), tenant), tenant);
}

export async function editMessageAction(
  leaseId: string,
  messageId: string,
  tenant: boolean,
  form: FormData,
): Promise<MessageOutcome> {
  return refresh(await editMessage(leaseId, messageId, form, await getLocale(), tenant), tenant);
}

export async function withdrawMessageAction(
  leaseId: string,
  messageId: string,
  tenant: boolean,
): Promise<MessageOutcome> {
  return refresh(await withdrawMessage(leaseId, messageId, await getLocale(), tenant), tenant);
}

/** The thread as a PDF/A, kept in the documents; the page is not revalidated since the thread did not change. */
export async function exportMessagesAction(leaseId: string, tenant: boolean): Promise<MessageOutcome> {
  return exportMessages(leaseId, await getLocale(), tenant);
}

export async function reportMessageAction(
  leaseId: string,
  messageId: string,
  tenant: boolean,
  form: FormData,
): Promise<MessageOutcome> {
  return refresh(await reportMessage(leaseId, messageId, form, await getLocale(), tenant), tenant);
}

/** Returns only messages matching the caller's accent-insensitive conversation query. */
export async function searchMessagesAction(
  leaseId: string,
  tenant: boolean,
  query: string,
): Promise<MessageThread | null> {
  if (query.trim().length > 200) return null;
  return fetchMessageThread(leaseId, await getLocale(), tenant, query);
}
