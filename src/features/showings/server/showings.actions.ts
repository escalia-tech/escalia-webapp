"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import type { ShowingOutcome } from "../schemas/showings.schema";
import {
  acknowledgeNotice,
  addWindow,
  bookShowing,
  cancelBooking,
  cancelWindow,
  confirmShowing,
  markAttendance,
  publishWindows,
  resendShowingCode,
} from "./showings.service";

const UNIT_PAGE = "/buildings/[id]";
const TENANT_PAGE = "/tenant/[leaseId]";

function refresh(outcome: ShowingOutcome, path: string): ShowingOutcome {
  if (outcome.status === "done") revalidatePath(path, "page");
  return outcome;
}

export async function addWindowAction(listingId: string, form: FormData): Promise<ShowingOutcome> {
  return refresh(await addWindow(listingId, form, await getLocale()), UNIT_PAGE);
}

export async function publishWindowsAction(listingId: string): Promise<ShowingOutcome> {
  return refresh(await publishWindows(listingId, await getLocale()), UNIT_PAGE);
}

export async function cancelWindowAction(windowId: string): Promise<ShowingOutcome> {
  return refresh(await cancelWindow(windowId, await getLocale()), UNIT_PAGE);
}

export async function markAttendanceAction(bookingId: string, attended: boolean): Promise<ShowingOutcome> {
  return refresh(await markAttendance(bookingId, attended, await getLocale()), UNIT_PAGE);
}

export async function bookShowingAction(
  slug: string,
  form: FormData,
): Promise<ShowingOutcome & { bookingId?: string }> {
  return bookShowing(slug, form, await getLocale());
}

export async function resendShowingCodeAction(bookingId: string): Promise<ShowingOutcome> {
  return resendShowingCode(bookingId, await getLocale());
}

export async function confirmShowingAction(bookingId: string, code: string): Promise<ShowingOutcome> {
  return confirmShowing(bookingId, code, await getLocale());
}

export async function cancelBookingAction(bookingId: string, token: string): Promise<ShowingOutcome> {
  return cancelBooking(bookingId, token, await getLocale());
}

export async function acknowledgeNoticeAction(noticeId: string): Promise<ShowingOutcome> {
  return refresh(await acknowledgeNotice(noticeId, await getLocale()), TENANT_PAGE);
}
