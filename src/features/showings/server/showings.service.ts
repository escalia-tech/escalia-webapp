import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  boardSchema,
  type EntryNotice,
  entryNoticeListSchema,
  isCode,
  isId,
  isSlug,
  isToken,
  type PublicSlot,
  parseBooking,
  parseWindow,
  publicSlotsSchema,
  type ShowingBoard,
  type ShowingOutcome,
} from "../schemas/showings.schema";

type Result = Awaited<ReturnType<typeof postBffAction>>;

function outcomeOf(result: Result): ShowingOutcome {
  return result.ok ? { status: "done" } : { status: "refused", message: result.message, code: result.code };
}

/** The showings card of a listing; when it cannot be read the rest of the unit page still shows (undefined). */
export async function fetchBoard(listingId: string, language: string): Promise<ShowingBoard | undefined> {
  if (!isId(listingId)) return undefined;
  try {
    return await fetchBffPage("showings.board", `/pages/listings/${listingId}/showings`, boardSchema, { language });
  } catch {
    return undefined;
  }
}

export async function addWindow(listingId: string, form: FormData, language: string): Promise<ShowingOutcome> {
  if (!isId(listingId)) return { status: "invalid", reason: "id" };
  const window = parseWindow(form);
  if (!window.ok) return { status: "invalid", reason: window.reason };
  return outcomeOf(
    await postBffAction("showings.add", `/actions/add-showing-window/${listingId}`, window.body, language),
  );
}

/** Publishes the draft windows; on an occupied unit this also sends the entry notice to the tenants. */
export async function publishWindows(listingId: string, language: string): Promise<ShowingOutcome> {
  if (!isId(listingId)) return { status: "invalid", reason: "id" };
  return outcomeOf(await postBffAction("showings.publish", `/actions/publish-showings/${listingId}`, {}, language));
}

export async function cancelWindow(windowId: string, language: string): Promise<ShowingOutcome> {
  if (!isId(windowId)) return { status: "invalid", reason: "id" };
  return outcomeOf(await postBffAction("showings.cancel", `/actions/cancel-showing-window/${windowId}`, {}, language));
}

export async function markAttendance(bookingId: string, attended: boolean, language: string): Promise<ShowingOutcome> {
  if (!isId(bookingId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction("showings.attendance", `/actions/mark-showing-attendance/${bookingId}`, { attended }, language),
  );
}

/** The slots a visitor can still book; an unreadable list is an empty one, never a broken page. */
export async function fetchPublicSlots(slug: string, language: string): Promise<PublicSlot[]> {
  if (!isSlug(slug)) return [];
  try {
    const page = await fetchBffPage("showings.slots", `/pages/public/listings/${slug}/showings`, publicSlotsSchema, {
      language,
    });
    return page.slots;
  } catch {
    return [];
  }
}

/** Holds the slot and sends the code; the body of the answer carries the booking to confirm. */
export async function bookShowing(
  slug: string,
  form: FormData,
  language: string,
): Promise<ShowingOutcome & { bookingId?: string }> {
  if (!isSlug(slug)) return { status: "invalid", reason: "id" };
  const booking = parseBooking(form, language.slice(0, 2));
  if (!booking.ok) return { status: "invalid", reason: booking.reason };
  const result = await postBffAction("showings.book", `/actions/public/book-showing/${slug}`, booking.body, language);
  const outcome = outcomeOf(result);
  if (!result.ok) return outcome;
  const body = result.body as { bookingId?: unknown };
  return typeof body.bookingId === "string" && isId(body.bookingId)
    ? { status: "done", bookingId: body.bookingId }
    : { status: "refused", message: undefined };
}

export async function resendShowingCode(bookingId: string, language: string): Promise<ShowingOutcome> {
  if (!isId(bookingId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction("showings.resend", `/actions/public/resend-showing-code/${bookingId}`, {}, language),
  );
}

export async function confirmShowing(bookingId: string, code: string, language: string): Promise<ShowingOutcome> {
  if (!isId(bookingId)) return { status: "invalid", reason: "id" };
  if (!isCode(code)) return { status: "invalid", reason: "code" };
  return outcomeOf(
    await postBffAction("showings.confirm", `/actions/public/confirm-showing/${bookingId}`, { code }, language),
  );
}

export async function cancelBooking(bookingId: string, token: string, language: string): Promise<ShowingOutcome> {
  if (!isId(bookingId) || !isToken(token)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction("showings.cancel.booking", `/actions/public/cancel-showing/${bookingId}`, { token }, language),
  );
}

/** What the tenant was told about visits to the unit, newest first; unreadable is null (the page still shows). */
export async function fetchEntryNotices(language: string): Promise<EntryNotice[] | null> {
  try {
    const page = await fetchBffPage("tenant.entryNotices", "/pages/tenant/entry-notices", entryNoticeListSchema, {
      language,
    });
    return page.items;
  } catch {
    return null;
  }
}

export async function acknowledgeNotice(noticeId: string, language: string): Promise<ShowingOutcome> {
  if (!isId(noticeId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction("tenant.entryNotice.ack", `/actions/acknowledge-entry-notice/${noticeId}`, {}, language),
  );
}
