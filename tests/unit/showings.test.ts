import { beforeEach, describe, expect, it, vi } from "vitest";

import { landlordNoticesSchema, parseNotice } from "@/features/showings/schemas/entries.schema";
import {
  drafts,
  entryNoticeListSchema,
  groupByDay,
  isCode,
  isId,
  isSlug,
  isToken,
  parseBooking,
  parseWindow,
  refusalMessage,
  showingProblem,
  started,
} from "@/features/showings/schemas/showings.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
const env = { bffBaseUrl: "http://bff.test" as string | undefined };
vi.mock("@/server/config/env", () => ({ getServerEnv: () => env }));

const LISTING = "0197a000-0000-7000-8000-000000000009";
const WINDOW = "0197a000-0000-7000-8000-00000000000a";
const BOOKING = "0197a000-0000-7000-8000-00000000000b";
const NOTICE = "0197a000-0000-7000-8000-00000000000c";
const SLUG = "abcdefghij";
const TOKEN = "t".repeat(24);
const answer = (status: number, body: unknown) =>
  vi.fn(async (..._args: unknown[]) =>
    status === 204 ? new Response(null, { status }) : new Response(JSON.stringify(body), { status }),
  );
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
};
const window = {
  date: "2027-01-20",
  startTime: "10:00",
  endTime: "12:00",
  slotMinutes: "15",
  capacity: "1",
};
const visitor = {
  slotStart: "2027-01-20T15:00:00Z",
  name: "Alex",
  email: "alex@example.com",
  visitors: "2",
};
const board = {
  occupied: true,
  windows: [
    {
      id: WINDOW,
      listingId: LISTING,
      date: "2027-01-20",
      startTime: "10:00",
      endTime: "12:00",
      slotMinutes: 15,
      capacity: 1,
      state: "DRAFT",
      bookings: [],
    },
    {
      id: BOOKING,
      listingId: LISTING,
      date: "2027-01-21",
      startTime: "10:00",
      endTime: "12:00",
      slotMinutes: 15,
      capacity: 1,
      state: "PUBLISHED",
      bookings: [],
    },
  ],
};

describe("showings (FR-APP-07, FR-MNT-04)", () => {
  beforeEach(() => {
    revalidatePath.mockClear();
    vi.unstubAllGlobals();
    env.bffBaseUrl = "http://bff.test";
  });

  it("checks the ids, the slug, the code and the token", () => {
    expect(isId(LISTING)).toBe(true);
    expect(isId("x")).toBe(false);
    expect(isSlug(SLUG)).toBe(true);
    expect(isSlug("A")).toBe(false);
    expect(isCode("123456")).toBe(true);
    expect(isCode("12345")).toBe(false);
    expect(isToken(TOKEN)).toBe(true);
    expect(isToken("short")).toBe(false);
  });

  it("reads the window form and refuses what the core would refuse", () => {
    expect(parseWindow(form(window))).toEqual({
      ok: true,
      body: {
        date: "2027-01-20",
        startTime: "10:00",
        endTime: "12:00",
        slotMinutes: 15,
        capacity: 1,
        instructions: null,
      },
    });
    const withText = parseWindow(form({ ...window, instructions: " Sonnez au 5 " }));
    expect(withText.ok && withText.body.instructions).toBe("Sonnez au 5");
    expect(parseWindow(form({ ...window, date: "soon" }))).toEqual({ ok: false, reason: "date" });
    expect(parseWindow(form({ ...window, date: "2027-13-45" }))).toEqual({ ok: false, reason: "date" });
    expect(parseWindow(form({ ...window, startTime: "25:00" }))).toEqual({ ok: false, reason: "time" });
    expect(parseWindow(form({ ...window, endTime: "9:00" }))).toEqual({ ok: false, reason: "time" });
    expect(parseWindow(form({ ...window, endTime: "10:00" }))).toEqual({ ok: false, reason: "time" });
    expect(parseWindow(form({ ...window, slotMinutes: "25" }))).toEqual({ ok: false, reason: "slot" });
    expect(parseWindow(form({ ...window, capacity: "6" }))).toEqual({ ok: false, reason: "capacity" });
    expect(parseWindow(form({ ...window, instructions: "x".repeat(301) }))).toEqual({
      ok: false,
      reason: "instructions",
    });
    expect(parseWindow(new FormData())).toEqual({ ok: false, reason: "date" });
  });

  it("reads the booking form of a visitor", () => {
    const ok = parseBooking(form(visitor), "fr");
    expect(ok).toEqual({
      ok: true,
      body: {
        slotStart: "2027-01-20T15:00:00Z",
        name: "Alex",
        email: "alex@example.com",
        phone: null,
        visitors: 2,
        language: "fr",
      },
    });
    const phone = parseBooking(form({ ...visitor, phone: "514 555 0101" }), "en");
    expect(phone.ok && phone.body.phone).toBe("514 555 0101");
    expect(parseBooking(form({ ...visitor, slotStart: "x" }), "fr")).toEqual({ ok: false, reason: "slot" });
    expect(parseBooking(form({ ...visitor, name: " " }), "fr")).toEqual({ ok: false, reason: "name" });
    expect(parseBooking(form({ ...visitor, name: "x".repeat(121) }), "fr")).toEqual({ ok: false, reason: "name" });
    expect(parseBooking(form({ ...visitor, email: "nope" }), "fr")).toEqual({ ok: false, reason: "email" });
    expect(parseBooking(form({ ...visitor, phone: "1".repeat(31) }), "fr")).toEqual({ ok: false, reason: "phone" });
    expect(parseBooking(form({ ...visitor, visitors: "5" }), "fr")).toEqual({ ok: false, reason: "visitors" });
    expect(parseBooking(form(visitor), "de")).toEqual({ ok: false, reason: "language" });
  });

  it("groups the slots by day in the building's time, soonest first", () => {
    const groups = groupByDay([
      { start: "2027-01-21T15:00:00Z" },
      { start: "2027-01-20T15:30:00Z" },
      { start: "2027-01-20T15:00:00Z" },
      { start: "2027-01-21T04:30:00Z" },
    ]);
    expect(groups.map((group) => [group.day, group.slots.length])).toEqual([
      ["2027-01-20", 3],
      ["2027-01-21", 1],
    ]);
    expect(groups[0]?.slots[0]?.start).toBe("2027-01-20T15:00:00Z");
  });

  it("knows when a visit started, how many windows wait and what went wrong", () => {
    expect(started("2027-01-20T15:00:00Z", Date.parse("2027-01-20T15:00:00Z"))).toBe(true);
    expect(started("2027-01-20T15:00:00Z", Date.parse("2027-01-20T14:59:00Z"))).toBe(false);
    expect(drafts(board as never)).toBe(1);
    expect(showingProblem({ status: "done" })).toBeUndefined();
    expect(showingProblem({ status: "invalid", reason: "time" })).toBe("time");
    expect(showingProblem({ status: "refused", message: "non" })).toBe("refused");
    expect(refusalMessage({ status: "refused", message: "non" })).toBe("non");
    expect(refusalMessage({ status: "done" })).toBeUndefined();
  });

  it("reads the board, undefined when unreadable or the id is bad", async () => {
    const { fetchBoard } = await import("@/features/showings/server/showings.service");
    vi.stubGlobal("fetch", answer(200, board));
    expect((await fetchBoard(LISTING, "fr-CA"))?.windows).toHaveLength(2);
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await fetchBoard(LISTING, "fr-CA")).toBeUndefined();
    expect(await fetchBoard("x", "fr-CA")).toBeUndefined();
  });

  it("sends the landlord's actions and revalidates the page", async () => {
    const actions = await import("@/features/showings/server/showings.actions");
    const fetcher = answer(200, {});
    vi.stubGlobal("fetch", fetcher);
    expect(await actions.addWindowAction(LISTING, form(window))).toEqual({ status: "done" });
    expect(await actions.publishWindowsAction(LISTING)).toEqual({ status: "done" });
    expect(await actions.cancelWindowAction(WINDOW)).toEqual({ status: "done" });
    expect(await actions.markAttendanceAction(BOOKING, true)).toEqual({ status: "done" });
    expect(fetcher.mock.calls.map((call) => String(call[0]).replace("http://bff.test", ""))).toEqual([
      `/actions/add-showing-window/${LISTING}`,
      `/actions/publish-showings/${LISTING}`,
      `/actions/cancel-showing-window/${WINDOW}`,
      `/actions/mark-showing-attendance/${BOOKING}`,
    ]);
    expect(revalidatePath).toHaveBeenCalledTimes(4 * 3);
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/units/[unitId]", "page");
    expect(await actions.addWindowAction("x", form(window))).toEqual({ status: "invalid", reason: "id" });
    expect(await actions.addWindowAction(LISTING, new FormData())).toEqual({ status: "invalid", reason: "date" });
    expect(await actions.publishWindowsAction("x")).toEqual({ status: "invalid", reason: "id" });
    expect(await actions.cancelWindowAction("x")).toEqual({ status: "invalid", reason: "id" });
    expect(await actions.markAttendanceAction("x", false)).toEqual({ status: "invalid", reason: "id" });
  });

  it("gives the core's refusal back as data, and does not refresh", async () => {
    const actions = await import("@/features/showings/server/showings.actions");
    vi.stubGlobal("fetch", answer(422, { code: "rule-violation", detail: "Moins de 24 heures." }));
    expect(await actions.publishWindowsAction(LISTING)).toEqual({
      status: "refused",
      message: "Moins de 24 heures.",
      code: "rule-violation",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("lists the free slots, and an empty list when unreadable or the slug is bad", async () => {
    const { fetchPublicSlots } = await import("@/features/showings/server/showings.service");
    vi.stubGlobal(
      "fetch",
      answer(200, { slots: [{ start: "2027-01-20T15:00:00Z", end: "2027-01-20T15:15:00Z", free: 1 }] }),
    );
    expect(await fetchPublicSlots(SLUG, "fr-CA")).toHaveLength(1);
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await fetchPublicSlots(SLUG, "fr-CA")).toEqual([]);
    expect(await fetchPublicSlots("../x", "fr-CA")).toEqual([]);
  });

  it("books, confirms and cancels as a visitor", async () => {
    const actions = await import("@/features/showings/server/showings.actions");
    vi.stubGlobal("fetch", answer(202, { bookingId: BOOKING }));
    expect(await actions.bookShowingAction(SLUG, form(visitor))).toEqual({ status: "done", bookingId: BOOKING });
    vi.stubGlobal("fetch", answer(202, {}));
    expect(await actions.bookShowingAction(SLUG, form(visitor))).toEqual({ status: "refused", message: undefined });
    vi.stubGlobal(
      "fetch",
      answer(409, {
        code: "screening.showing.slot_unavailable",
        detail: "Cette heure n'est plus offerte. Choisissez-en une autre.",
      }),
    );
    expect(await actions.bookShowingAction(SLUG, form(visitor))).toEqual({
      status: "refused",
      message: "Cette heure n'est plus offerte. Choisissez-en une autre.",
      code: "screening.showing.slot_unavailable",
    });
    expect(await actions.bookShowingAction("x", form(visitor))).toEqual({ status: "invalid", reason: "id" });
    expect(await actions.bookShowingAction(SLUG, new FormData())).toEqual({ status: "invalid", reason: "slot" });

    vi.stubGlobal("fetch", answer(200, {}));
    expect(await actions.confirmShowingAction(BOOKING, "123456")).toEqual({ status: "done" });
    expect(await actions.resendShowingCodeAction(BOOKING)).toEqual({ status: "done" });
    expect(await actions.resendShowingCodeAction("bad")).toEqual({ status: "invalid", reason: "id" });
    expect(await actions.confirmShowingAction("x", "123456")).toEqual({ status: "invalid", reason: "id" });
    expect(await actions.confirmShowingAction(BOOKING, "12")).toEqual({ status: "invalid", reason: "code" });

    vi.stubGlobal("fetch", answer(204, {}));
    expect(await actions.cancelBookingAction(BOOKING, TOKEN)).toEqual({ status: "done" });
    expect(await actions.cancelBookingAction("x", TOKEN)).toEqual({ status: "invalid", reason: "id" });
    expect(await actions.cancelBookingAction(BOOKING, "short")).toEqual({ status: "invalid", reason: "id" });
  });

  it("reads generated repair entry notices without allowing manual repair notice creation", () => {
    const notice = {
      id: NOTICE,
      type: "REPAIR",
      reason: "Repair visit",
      who: "Plomberie ABC",
      landlordPresent: false,
      windows: [{ start: "2027-01-20T15:00:00Z", end: "2027-01-20T17:00:00Z" }],
      state: "SENT",
      sentAt: "2027-01-12T15:00:00Z",
    };
    expect(
      entryNoticeListSchema.parse({ items: [{ ...notice, unitLabel: "2", acknowledged: false }] }).items[0]?.type,
    ).toBe("REPAIR");
    expect(
      landlordNoticesSchema.parse({
        items: [{ ...notice, recipients: 1, acknowledged: 0, agreementFor: [], tenants: 1, agreed: 0, proposals: [] }],
      }).items[0]?.type,
    ).toBe("REPAIR");
    expect(parseNotice(form({ ...window, type: "REPAIR", reason: notice.reason, who: notice.who }))).toEqual({
      ok: false,
      reason: "type",
    });
  });

  it("reads the notices of entry of a tenant and acknowledges one", async () => {
    const { fetchEntryNotices } = await import("@/features/showings/server/showings.service");
    const actions = await import("@/features/showings/server/showings.actions");
    const notice = {
      id: NOTICE,
      unitLabel: "2",
      type: "SHOWING_BUYER",
      reason: "Visite",
      who: "Marie",
      landlordPresent: true,
      windows: [{ start: "2027-01-20T15:00:00Z", end: "2027-01-20T17:00:00Z" }],
      state: "SENT",
      sentAt: "2027-01-12T15:00:00Z",
      acknowledged: false,
    };
    vi.stubGlobal("fetch", answer(200, { items: [notice] }));
    expect(await fetchEntryNotices("fr-CA")).toHaveLength(1);
    vi.stubGlobal("fetch", answer(500, {}));
    await expect(fetchEntryNotices("fr-CA")).rejects.toThrow();
    vi.stubGlobal("fetch", answer(200, {}));
    expect(await actions.acknowledgeNoticeAction(NOTICE)).toEqual({ status: "done" });
    expect(revalidatePath).toHaveBeenCalledOnce();
    expect(await actions.acknowledgeNoticeAction("x")).toEqual({ status: "invalid", reason: "id" });
  });

  it("serves the calendar file of a booking with the token of the email, and nothing else", async () => {
    const { fetchCalendar } = await import("@/features/showings/server/showings-calendar");
    const fetcher = vi.fn(async (..._args: unknown[]) => new Response("BEGIN:VCALENDAR", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    const ok = await fetchCalendar(new URLSearchParams({ booking: BOOKING, token: TOKEN }));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toContain("text/calendar");
    expect(ok.headers.get("content-disposition")).toContain("attachment");
    expect(await ok.text()).toBe("BEGIN:VCALENDAR");
    expect(String(fetcher.mock.calls[0]?.[0])).toBe(
      `http://bff.test/pages/public/showing-bookings/${BOOKING}/calendar?token=${TOKEN}`,
    );
    expect((await fetchCalendar(new URLSearchParams({ booking: "x", token: TOKEN }))).status).toBe(404);
    expect((await fetchCalendar(new URLSearchParams({ booking: BOOKING, token: "short" }))).status).toBe(404);
    vi.stubGlobal("fetch", answer(404, {}));
    expect((await fetchCalendar(new URLSearchParams({ booking: BOOKING, token: TOKEN }))).status).toBe(404);
    vi.stubGlobal("fetch", answer(500, {}));
    expect((await fetchCalendar(new URLSearchParams({ booking: BOOKING, token: TOKEN }))).status).toBe(502);
    env.bffBaseUrl = undefined;
    expect((await fetchCalendar(new URLSearchParams({ booking: BOOKING, token: TOKEN }))).status).toBe(404);
  });
});
