import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildingMaintenanceSchema,
  monthOf,
  parseCompletion,
  parseCustomTask,
  parseEquipment,
  parseRecommended,
  parseVisit,
} from "@/features/preventive/schemas/preventive.schema";
import {
  addCustomTask,
  addEquipment,
  addRecommended,
  completeOccurrence,
  fetchBuildingMaintenance,
  fetchMaintenanceCalendar,
  scheduleOccurrence,
  skipOccurrence,
} from "@/features/preventive/server/preventive.service";

vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => "ESCALIA_SESSION=abc", get: () => undefined }),
}));

const ID = "0197a000-0000-7000-8000-000000000001";
const TODAY = "2027-01-12";
const form = (fields: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    for (const one of Array.isArray(value) ? value : [value]) data.append(name, one);
  }
  return data;
};
const occurrence = {
  id: ID,
  taskId: ID,
  dueOn: "2027-02-01",
  state: "PLANNED",
  overdue: false,
  documentIds: [],
  noticeIds: [],
};
const PAGE = {
  buildingId: ID,
  today: TODAY,
  equipment: [
    {
      id: ID,
      buildingId: ID,
      type: "WATER_HEATER",
      installedOn: "2017-06-01",
      documentIds: [],
      endOfLifeYear: 2027,
      endOfLifeSoon: true,
    },
  ],
  tasks: [
    {
      id: ID,
      buildingId: ID,
      templateCode: "SMOKE_ALARM_TEST",
      recurrence: { kind: "EVERY_MONTHS", intervalMonths: 6 },
      requiresUnitEntry: true,
      affectsServices: false,
      scope: "ALL_UNITS",
      unitIds: [],
      nextDueOn: "2027-02-01",
      fromDoneDate: false,
      active: true,
    },
  ],
  open: [occurrence],
  history: [],
  templates: [
    {
      code: "FURNACE_SERVICE",
      recurrence: { kind: "YEARLY_IN_MONTH", month: 10 },
      requiresUnitEntry: false,
      affectsServices: true,
      scope: "BUILDING",
      suggestedFirstDueOn: "2027-10-01",
      added: false,
    },
  ],
};

describe("the recommended set (FR-MNT-06 AC-1)", () => {
  it("sends each ticked template with its first date", () => {
    expect(
      parseRecommended(
        form({
          template: ["FURNACE_SERVICE", "ROOF_INSPECTION"],
          "firstDueOn.FURNACE_SERVICE": "2027-10-01",
          "firstDueOn.ROOF_INSPECTION": "2027-05-01",
        }),
      ),
    ).toEqual({
      ok: true,
      body: {
        items: [
          { templateCode: "FURNACE_SERVICE", firstDueOn: "2027-10-01" },
          { templateCode: "ROOF_INSPECTION", firstDueOn: "2027-05-01" },
        ],
      },
    });
  });

  it("needs a tick and a date", () => {
    expect(parseRecommended(form({}))).toEqual({ ok: false, reason: "templates" });
    expect(parseRecommended(form({ template: "FURNACE_SERVICE" }))).toEqual({ ok: false, reason: "date" });
  });
});

describe("a task the landlord writes", () => {
  const VALID = { title: " Lavage des vitres ", firstDueOn: "2027-04-15", kind: "EVERY_MONTHS", intervalMonths: "6" };

  it("keeps the interval, the month or neither", () => {
    expect(parseCustomTask(form(VALID))).toEqual({
      ok: true,
      body: {
        items: [
          {
            title: "Lavage des vitres",
            recurrence: { kind: "EVERY_MONTHS", intervalMonths: 6 },
            firstDueOn: "2027-04-15",
            requiresUnitEntry: false,
            affectsServices: false,
            scope: "BUILDING",
          },
        ],
      },
    });
    const yearly = parseCustomTask(form({ ...VALID, kind: "YEARLY_IN_MONTH", requiresUnitEntry: "on" }));
    expect(yearly).toMatchObject({
      ok: true,
      body: { items: [{ recurrence: { kind: "YEARLY_IN_MONTH", month: 4 }, scope: "ALL_UNITS" }] },
    });
    expect(parseCustomTask(form({ ...VALID, kind: "ONCE", affectsServices: "on" }))).toMatchObject({
      ok: true,
      body: { items: [{ recurrence: { kind: "ONCE" }, affectsServices: true }] },
    });
  });

  it("refuses what the core would refuse", () => {
    expect(parseCustomTask(form({ ...VALID, title: " " }))).toEqual({ ok: false, reason: "title" });
    expect(parseCustomTask(form({ ...VALID, firstDueOn: "demain" }))).toEqual({ ok: false, reason: "date" });
    expect(parseCustomTask(form({ ...VALID, kind: "WEEKLY" }))).toEqual({ ok: false, reason: "interval" });
    expect(parseCustomTask(form({ ...VALID, intervalMonths: "0" }))).toEqual({ ok: false, reason: "interval" });
    expect(parseCustomTask(form({ ...VALID, intervalMonths: "241" }))).toEqual({ ok: false, reason: "interval" });
  });
});

describe("an equipment (BR-1)", () => {
  it("keeps only what was typed", () => {
    expect(parseEquipment(form({ type: "FURNACE", unitId: "", brand: "" }), TODAY)).toEqual({
      ok: true,
      body: { type: "FURNACE" },
    });
    expect(
      parseEquipment(
        form({
          type: "WATER_HEATER",
          unitId: ID,
          brand: "Giant",
          model: "142",
          installedOn: "2017-06-01",
          expectedLifeYears: "12",
          notes: "Sous-sol",
        }),
        TODAY,
      ),
    ).toEqual({
      ok: true,
      body: {
        type: "WATER_HEATER",
        unitId: ID,
        brand: "Giant",
        model: "142",
        installedOn: "2017-06-01",
        expectedLifeYears: 12,
        notes: "Sous-sol",
      },
    });
  });

  it("refuses a wrong type, a future install date or a wrong life", () => {
    expect(parseEquipment(form({ type: "ROCKET" }), TODAY)).toEqual({ ok: false, reason: "type" });
    expect(parseEquipment(form({ type: "ROOF", installedOn: "2027-01-13" }), TODAY)).toEqual({
      ok: false,
      reason: "installedOn",
    });
    expect(parseEquipment(form({ type: "ROOF", expectedLifeYears: "0" }), TODAY)).toEqual({
      ok: false,
      reason: "life",
    });
  });
});

describe("done, scheduled", () => {
  it("a completion is not in the future", () => {
    expect(parseCompletion(form({ doneOn: TODAY, doneBy: "Chauffage Roy", note: "" }), TODAY)).toEqual({
      ok: true,
      body: { doneOn: TODAY, doneBy: "Chauffage Roy" },
    });
    expect(parseCompletion(form({ doneOn: "2027-01-13" }), TODAY)).toEqual({ ok: false, reason: "doneOn" });
  });

  it("a visit is one window in Montreal time with someone named", () => {
    expect(
      parseVisit(form({ date: "2027-02-01", start: "10:00", end: "12:00", who: "Roy", landlordPresent: "on" })),
    ).toEqual({
      ok: true,
      body: {
        windows: [{ start: "2027-02-01T15:00:00.000Z", end: "2027-02-01T17:00:00.000Z" }],
        who: "Roy",
        landlordPresent: true,
      },
    });
    expect(parseVisit(form({ date: "2027-02-01", start: "12:00", end: "10:00", who: "Roy" }))).toEqual({
      ok: false,
      reason: "visit",
    });
    expect(parseVisit(form({ date: "2027-02-01", start: "10:00", end: "12:00" }))).toEqual({
      ok: false,
      reason: "who",
    });
  });

  it("groups by month", () => {
    expect(monthOf("2027-10-01")).toBe("2027-10");
  });
});

describe("the preventive maintenance of a building", () => {
  const stubFetch = (status: number, body: unknown) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(body), { status })),
    );
  beforeEach(() => vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test"));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("reads the building page and the calendar", async () => {
    expect(buildingMaintenanceSchema.safeParse(PAGE).success).toBe(true);
    stubFetch(200, PAGE);
    expect((await fetchBuildingMaintenance(ID, "fr-CA")).equipment[0]?.endOfLifeYear).toBe(2027);
    stubFetch(200, {
      today: TODAY,
      items: [{ occurrence, buildingId: ID, buildingName: "Villeray", templateCode: "SMOKE_ALARM_TEST" }],
    });
    expect((await fetchMaintenanceCalendar("fr-CA")).items[0]?.buildingName).toBe("Villeray");
    expect(String((vi.mocked(fetch).mock.calls.at(-1) as unknown[])[0])).toContain("/pages/maintenance-calendar");
    expect(() => fetchBuildingMaintenance("nope", "fr-CA")).toThrow();
  });

  it("sends the actions and tells what the core answered", async () => {
    stubFetch(201, {});
    const recommended = form({ template: "FURNACE_SERVICE", "firstDueOn.FURNACE_SERVICE": "2027-10-01" });
    expect(await addRecommended(ID, recommended, "fr-CA")).toEqual({ status: "saved" });
    expect(await addCustomTask(ID, form({ title: "Vitres", firstDueOn: TODAY, kind: "ONCE" }), "fr-CA")).toEqual({
      status: "saved",
    });
    expect(await addEquipment(ID, TODAY, form({ type: "ROOF" }), "fr-CA")).toEqual({ status: "saved" });
    stubFetch(200, {});
    expect(await skipOccurrence(ID, "fr-CA")).toEqual({ status: "saved" });
    expect(String((vi.mocked(fetch).mock.calls.at(-1) as unknown[])[0])).toContain(
      `/actions/skip-task-occurrence/${ID}`,
    );

    stubFetch(200, { occurrence, nextDueOn: "2027-08-01" });
    expect(await completeOccurrence(ID, TODAY, form({ doneOn: TODAY }), "fr-CA")).toEqual({
      status: "saved",
      nextDueOn: "2027-08-01",
    });
    stubFetch(200, { occurrence });
    expect(await completeOccurrence(ID, TODAY, form({ doneOn: TODAY }), "fr-CA")).toEqual({
      status: "saved",
      nextDueOn: null,
    });

    const visit = form({ date: "2027-02-01", start: "10:00", end: "12:00", who: "Roy" });
    stubFetch(200, {
      occurrence: { ...occurrence, state: "SCHEDULED" },
      noticesSent: 3,
      buildingNoticeSuggested: true,
    });
    expect(await scheduleOccurrence(ID, visit, "fr-CA")).toEqual({
      status: "saved",
      noticesSent: 3,
      buildingNoticeSuggested: true,
    });
    stubFetch(200, {});
    expect(await scheduleOccurrence(ID, visit, "fr-CA")).toEqual({ status: "saved" });

    stubFetch(422, { code: "maintenance.occurrence.state", detail: "Cette échéance est déjà faite ou sautée." });
    expect(await addRecommended(ID, recommended, "fr-CA")).toEqual({
      status: "refused",
      message: "Cette échéance est déjà faite ou sautée.",
    });
    expect(await completeOccurrence(ID, TODAY, form({ doneOn: TODAY }), "fr-CA")).toMatchObject({ status: "refused" });
    expect(await scheduleOccurrence(ID, visit, "fr-CA")).toMatchObject({ status: "refused" });
    expect(await skipOccurrence(ID, "fr-CA")).toMatchObject({ status: "refused" });
  });

  it("refuses bad input without calling the BFF", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect(await addRecommended("nope", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await addRecommended(ID, form({}), "fr-CA")).toEqual({ status: "invalid", reason: "templates" });
    expect(await addCustomTask("nope", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await addEquipment(ID, "today", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await completeOccurrence("nope", TODAY, form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await completeOccurrence(ID, TODAY, form({}), "fr-CA")).toEqual({ status: "invalid", reason: "doneOn" });
    expect(await skipOccurrence("nope", "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await scheduleOccurrence("nope", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await scheduleOccurrence(ID, form({}), "fr-CA")).toEqual({ status: "invalid", reason: "visit" });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
