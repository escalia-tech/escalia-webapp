"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { BatchOutcome, NoticeOutcome } from "../schemas/renewal-notices.schema";
import {
  answerNotice,
  confirmTenantReceipt,
  prepareNotice,
  prepareNotices,
  recordDelivery,
  recordPaperAnswer,
  sendNotice,
  sendNotices,
  signNotice,
  signNoticesAtOnce,
  type TenantAnswerOutcome,
  withdrawNotice,
} from "./renewal-notices.service";

function refresh(outcome: NoticeOutcome): NoticeOutcome {
  if (outcome.status === "done") revalidatePath(appPage("/leases/[leaseId]"), "page");
  return outcome;
}

export async function prepareNoticeAction(leaseId: string, form: FormData): Promise<NoticeOutcome> {
  return refresh(await prepareNotice(leaseId, form, await getLocale()));
}

export async function signNoticeAction(noticeId: string): Promise<NoticeOutcome> {
  return refresh(await signNotice(noticeId, await getLocale()));
}

export async function sendNoticeAction(noticeId: string): Promise<NoticeOutcome> {
  return refresh(await sendNotice(noticeId, await getLocale()));
}

export async function withdrawNoticeAction(noticeId: string): Promise<NoticeOutcome> {
  return refresh(await withdrawNotice(noticeId, await getLocale()));
}

export async function recordDeliveryAction(noticeId: string, form: FormData): Promise<NoticeOutcome> {
  return refresh(await recordDelivery(noticeId, form, await getLocale()));
}

export async function recordPaperAnswerAction(noticeId: string, form: FormData): Promise<NoticeOutcome> {
  return refresh(await recordPaperAnswer(noticeId, form, await getLocale()));
}

export async function answerNoticeAction(
  leaseId: string,
  noticeId: string,
  answer: string,
): Promise<TenantAnswerOutcome> {
  const outcome = await answerNotice(leaseId, noticeId, answer, await getLocale());
  if (outcome.status === "done") revalidatePath(appPage("/tenant/[leaseId]/notices/[noticeId]"), "page");
  return outcome;
}

export async function confirmNoticeReceiptAction(leaseId: string, noticeId: string): Promise<boolean> {
  const confirmed = await confirmTenantReceipt(leaseId, noticeId, await getLocale());
  if (confirmed) revalidatePath(appPage("/tenant/[leaseId]/notices/[noticeId]"), "page");
  return confirmed;
}

function refreshBatch(outcome: BatchOutcome): BatchOutcome {
  if (outcome.status === "done") {
    revalidatePath(appPage("/leases/[leaseId]"), "page");
    revalidatePath(appPage("/buildings/[id]"), "page");
  }
  return outcome;
}

export async function prepareNoticesAction(calculationId: string, form: FormData): Promise<BatchOutcome> {
  return refreshBatch(await prepareNotices(calculationId, form, await getLocale()));
}

export async function signNoticesAtOnceAction(noticeIds: string[], form: FormData): Promise<BatchOutcome> {
  return refreshBatch(await signNoticesAtOnce(noticeIds, form, await getLocale()));
}

export async function sendNoticesAction(noticeIds: string[]): Promise<BatchOutcome> {
  return refreshBatch(await sendNotices(noticeIds, await getLocale()));
}
