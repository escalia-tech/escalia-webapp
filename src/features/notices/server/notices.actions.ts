"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { NoticeOutcome } from "../schemas/notices.schema";
import { cancelNotice, correctNotice, pinNotice, publishNotice } from "./notices.service";

const BUILDING_PAGE = appPage("/buildings/[id]");

function refresh(outcome: NoticeOutcome): NoticeOutcome {
  if (outcome.status === "done") revalidatePath(BUILDING_PAGE, "page");
  return outcome;
}

export async function publishNoticeAction(
  buildingId: string,
  unitIds: string[],
  form: FormData,
): Promise<NoticeOutcome> {
  return refresh(await publishNotice(buildingId, form, await getLocale(), unitIds));
}

export async function correctNoticeAction(noticeId: string, form: FormData): Promise<NoticeOutcome> {
  return refresh(await correctNotice(noticeId, form, await getLocale()));
}

export async function cancelNoticeAction(noticeId: string): Promise<NoticeOutcome> {
  return refresh(await cancelNotice(noticeId, await getLocale()));
}

export async function pinNoticeAction(noticeId: string, pinned: boolean): Promise<NoticeOutcome> {
  return refresh(await pinNotice(noticeId, pinned, await getLocale()));
}
