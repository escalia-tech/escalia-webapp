"use server";

import { revalidatePath } from "next/cache";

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

const UNIT_PAGE = "/buildings/[id]";
const TENANT_PAGE = "/tenant/[leaseId]";

function refresh(outcome: ShowingOutcome, path: string): ShowingOutcome {
  if (outcome.status === "done") revalidatePath(path, "page");
  return outcome;
}

export async function sendNoticeAction(unitId: string, form: FormData): Promise<ShowingOutcome> {
  return refresh(await sendNotice(unitId, form, await getLocale()), UNIT_PAGE);
}

export async function cancelNoticeAction(noticeId: string): Promise<ShowingOutcome> {
  return refresh(await cancelNotice(noticeId, await getLocale()), UNIT_PAGE);
}

export async function recordUrgentAction(unitId: string, form: FormData): Promise<ShowingOutcome> {
  return refresh(await recordUrgent(unitId, form, await getLocale()), UNIT_PAGE);
}

export async function sendMajorWorkAction(unitId: string, form: FormData): Promise<ShowingOutcome> {
  return refresh(await sendMajorWork(unitId, form, await getLocale()), UNIT_PAGE);
}

export async function agreeNoticeAction(noticeId: string): Promise<ShowingOutcome> {
  return refresh(await agreeNotice(noticeId, await getLocale()), TENANT_PAGE);
}

export async function proposeOtherTimeAction(noticeId: string, form: FormData): Promise<ShowingOutcome> {
  return refresh(await proposeOtherTime(noticeId, form, await getLocale()), TENANT_PAGE);
}
