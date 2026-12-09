import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  instantOf,
  landlordNoticesSchema,
  parseMajorWork,
  parseNotice,
  parseOtherTime,
  parseUrgent,
} from "@/features/showings/schemas/entries.schema";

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

const UNIT = "0197a000-0000-7000-8000-000000000001";
const NOTICE = "0197a000-0000-7000-8000-000000000002";
const answer = (status: number, body: unknown) =>
  vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify(body), { status }));
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
};
const notice = {
  type: "INSPECTION",
  reason: "Chauffe-eau",
  who: "Marc, plombier",
  date: "2027-02-01",
  startTime: "10:00",
  endTime: "12:00",
  landlordPresent: "on",
};
const urgent = { date: "2027-01-10", time: "03:30", reason: "Fuite", actions: "Valve fermée" };
const works = { nature: "Toiture", startDate: "2027-06-01", expectedDays: "10", evacuationDays: "0" };

describe("entries of a unit (FR-MNT-04)", () => {
  beforeEach(() => {
    revalidatePath.mockClear();
    vi.unstubAllGlobals();
    env.bffBaseUrl = "http://bff.test";
  });

  it("turns a wall-clock time of Quebec into an instant, winter and summer", () => {
    expect(instantOf("2027-02-01", "10:00")).toBe("2027-02-01T15:00:00.000Z");
    expect(instantOf("2027-07-01", "10:00")).toBe("2027-07-01T14:00:00.000Z");
  });

  it("reads the notice form", () => {
    expect(parseNotice(form(notice))).toEqual({
      ok: true,
      body: {
        type: "INSPECTION",
        reason: "Chauffe-eau",
        who: "Marc, plombier",
        landlordPresent: true,
        windows: [{ start: "2027-02-01T15:00:00.000Z", end: "2027-02-01T17:00:00.000Z" }],
        askTenantAgreement: false,
      },
    });
    const asked = parseNotice(form({ ...notice, askTenantAgreement: "on" }));
    expect(asked.ok && asked.body.askTenantAgreement).toBe(true);
    expect(parseNotice(form({ ...notice, type: "x" }))).toEqual({ ok: false, reason: "type" });
    expect(parseNotice(form({ ...notice, reason: "" }))).toEqual({ ok: false, reason: "reason" });
    expect(parseNotice(form({ ...notice, who: "" }))).toEqual({ ok: false, reason: "who" });
    expect(parseNotice(form({ ...notice, date: "soon" }))).toEqual({ ok: false, reason: "date" });
    expect(parseNotice(form({ ...notice, endTime: "09:00" }))).toEqual({ ok: false, reason: "time" });
    expect(parseNotice(form({ ...notice, startTime: "99:00" }))).toEqual({ ok: false, reason: "time" });
  });

  it("reads the urgent-entry form", () => {
    expect(parseUrgent(form(urgent))).toEqual({
      ok: true,
      body: { occurredAt: "2027-01-10T08:30:00.000Z", reason: "Fuite", actions: "Valve fermée" },
    });
    expect(parseUrgent(form({ ...urgent, date: "x" }))).toEqual({ ok: false, reason: "date" });
    expect(parseUrgent(form({ ...urgent, time: "x" }))).toEqual({ ok: false, reason: "time" });
    expect(parseUrgent(form({ ...urgent, reason: "" }))).toEqual({ ok: false, reason: "reason" });
    expect(parseUrgent(form({ ...urgent, actions: "" }))).toEqual({ ok: false, reason: "actions" });
  });

  it("reads the major-work form", () => {
    expect(parseMajorWork(form(works))).toEqual({
      ok: true,
      body: {
        nature: "Toiture",
        startDate: "2027-06-01",
        expectedDays: 10,
        evacuationDays: 0,
        compensation: null,
        conditions: null,
      },
    });
    const full = parseMajorWork(form({ ...works, compensation: " 500 $ ", conditions: " Retour le 15 " }));
    expect(full.ok && [full.body.compensation, full.body.conditions]).toEqual(["500 $", "Retour le 15"]);
    expect(parseMajorWork(form({ ...works, nature: "" }))).toEqual({ ok: false, reason: "nature" });
    expect(parseMajorWork(form({ ...works, startDate: "x" }))).toEqual({ ok: false, reason: "date" });
    expect(parseMajorWork(form({ ...works, expectedDays: "0" }))).toEqual({ ok: false, reason: "days" });
    expect(parseMajorWork(form({ ...works, evacuationDays: "-1" }))).toEqual({ ok: false, reason: "days" });
    expect(parseMajorWork(form({ ...works, compensation: "x".repeat(501) }))).toEqual({ ok: false, reason: "note" });
  });

  it("reads the message that proposes another time", () => {
    expect(parseOtherTime(form({ message: " Jeudi " }))).toEqual({ ok: true, body: { message: "Jeudi" } });
    expect(parseOtherTime(form({ message: "" }))).toEqual({ ok: false, reason: "message" });
  });

  it("reads the lists of a unit and leaves a list it cannot read undefined", async () => {
    const { fetchEntries } = await import("@/features/showings/server/entries.service");
    const empty = { items: [] };
    vi.stubGlobal("fetch", answer(200, empty));
    expect(await fetchEntries(UNIT, "fr-CA")).toEqual({ notices: [], urgent: [], works: [] });
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await fetchEntries(UNIT, "fr-CA")).toEqual({ notices: undefined, urgent: undefined, works: undefined });
    expect(await fetchEntries("x", "fr-CA")).toEqual({ notices: undefined, urgent: undefined, works: undefined });
    expect(landlordNoticesSchema.parse(empty).items).toEqual([]);
  });

  it("sends the landlord's and the tenant's actions and revalidates the page", async () => {
    const actions = await import("@/features/showings/server/entries.actions");
    const fetcher = answer(200, {});
    vi.stubGlobal("fetch", fetcher);
    expect(await actions.sendNoticeAction(UNIT, form(notice))).toEqual({ status: "done" });
    expect(await actions.cancelNoticeAction(NOTICE)).toEqual({ status: "done" });
    expect(await actions.recordUrgentAction(UNIT, form(urgent))).toEqual({ status: "done" });
    expect(await actions.sendMajorWorkAction(UNIT, form(works))).toEqual({ status: "done" });
    expect(await actions.agreeNoticeAction(NOTICE)).toEqual({ status: "done" });
    expect(await actions.proposeOtherTimeAction(NOTICE, form({ message: "Jeudi" }))).toEqual({ status: "done" });
    expect(fetcher.mock.calls.map((call) => new URL(String(call[0])).pathname)).toEqual([
      `/actions/send-entry-notice/${UNIT}`,
      `/actions/cancel-entry-notice/${NOTICE}`,
      `/actions/record-urgent-entry/${UNIT}`,
      `/actions/send-major-work-notice/${UNIT}`,
      `/actions/agree-entry-notice/${NOTICE}`,
      `/actions/propose-other-time/${NOTICE}`,
    ]);
    // Landlord actions refresh the unit and building pages (3), tenant actions their lease page (1).
    expect(revalidatePath).toHaveBeenCalledTimes(4 * 3 + 2);
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/units/[unitId]", "page");
  });

  it("refuses a bad id or form before calling the core, and relays a refusal of the core", async () => {
    const actions = await import("@/features/showings/server/entries.actions");
    const fetcher = answer(422, { title: "Délai", code: "rule.violation" });
    vi.stubGlobal("fetch", fetcher);
    expect(await actions.sendNoticeAction("x", form(notice))).toEqual({ status: "invalid", reason: "id" });
    expect(await actions.sendNoticeAction(UNIT, new FormData())).toEqual({ status: "invalid", reason: "type" });
    expect(await actions.cancelNoticeAction("x")).toEqual({ status: "invalid", reason: "id" });
    expect(await actions.recordUrgentAction("x", form(urgent))).toEqual({ status: "invalid", reason: "id" });
    expect(await actions.recordUrgentAction(UNIT, new FormData())).toEqual({ status: "invalid", reason: "date" });
    expect(await actions.sendMajorWorkAction("x", form(works))).toEqual({ status: "invalid", reason: "id" });
    expect(await actions.sendMajorWorkAction(UNIT, new FormData())).toEqual({ status: "invalid", reason: "nature" });
    expect(await actions.agreeNoticeAction("x")).toEqual({ status: "invalid", reason: "id" });
    expect(await actions.proposeOtherTimeAction("x", form({ message: "a" }))).toEqual({
      status: "invalid",
      reason: "id",
    });
    expect(await actions.proposeOtherTimeAction(NOTICE, new FormData())).toEqual({
      status: "invalid",
      reason: "message",
    });
    expect(fetcher).not.toHaveBeenCalled();
    const refused = await actions.sendNoticeAction(UNIT, form(notice));
    expect(refused.status).toBe("refused");
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
