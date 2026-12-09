"use server";

import { getLocale } from "next-intl/server";

import type { ShowingOutcome } from "../schemas/showings.schema";
import {
  agreeNotice,
  cancelNotice,
  proposeOtherTime,
  recordUrgent,
  sendMajorWork,
  sendNotice,
} from "./entries.service";
import { LANDLORD_PAGES, refresh, TENANT_PAGES } from "./refresh";

export async function sendNoticeAction(unitId: string, form: FormData): Promise<ShowingOutcome> {
  return refresh(await sendNotice(unitId, form, await getLocale()), LANDLORD_PAGES);
}

export async function cancelNoticeAction(noticeId: string): Promise<ShowingOutcome> {
  return refresh(await cancelNotice(noticeId, await getLocale()), LANDLORD_PAGES);
}

export async function recordUrgentAction(unitId: string, form: FormData): Promise<ShowingOutcome> {
  return refresh(await recordUrgent(unitId, form, await getLocale()), LANDLORD_PAGES);
}

export async function sendMajorWorkAction(unitId: string, form: FormData): Promise<ShowingOutcome> {
  return refresh(await sendMajorWork(unitId, form, await getLocale()), LANDLORD_PAGES);
}

export async function agreeNoticeAction(noticeId: string): Promise<ShowingOutcome> {
  return refresh(await agreeNotice(noticeId, await getLocale()), TENANT_PAGES);
}

export async function proposeOtherTimeAction(noticeId: string, form: FormData): Promise<ShowingOutcome> {
  return refresh(await proposeOtherTime(noticeId, form, await getLocale()), TENANT_PAGES);
}
