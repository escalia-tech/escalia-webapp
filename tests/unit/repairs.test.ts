import { createElement, useState } from "react";

import { createTranslator, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TenantLease } from "@/features/leases/schemas/leases.schema";
import { RepairDetailRoute } from "@/features/repairs/components/repair-routes";
import {
  needsEmergencyGuidance,
  parseRepairPage,
  type RepairView,
  repairDetailSchema,
  repairLeases,
  repairPageSchema,
  supportedActions,
} from "@/features/repairs/schemas/repairs.schema";
import { createRepair, fetchRepair, fetchRepairs, updateRepair } from "@/features/repairs/server/repairs.service";
import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import enRepairs from "../../messages/en-CA/repairs.json";
import frRepairs from "../../messages/fr-CA/repairs.json";

const { locale } = vi.hoisted(() => ({ locale: { current: "en-CA" as "en-CA" | "fr-CA" } }));
const repairs = { "en-CA": enRepairs, "fr-CA": frRepairs };

vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  return { ...react, useState: vi.fn(react.useState) };
});
vi.mock("next-intl/server", () => ({
  getLocale: async () => locale.current,
  getTranslations: async (namespace: string) =>
    namespace === "repairs"
      ? createTranslator({ locale: locale.current, messages: repairs[locale.current] })
      : () => "",
}));
vi.mock("@/components/layout/page-header", () => ({ PageHeader: () => null }));
vi.mock("@/features/leases/server/leases.service", () => ({ fetchTenantHome: vi.fn(), fetchTenantLeases: vi.fn() }));
vi.mock("@/features/repairs/server/repairs.actions", () => ({
  createRepairAction: vi.fn(),
  updateRepairAction: vi.fn(),
}));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@/server/bff-pages/client", () => ({ fetchBffPage: vi.fn(), postBffAction: vi.fn() }));
vi.mock("@/lib/observability/logger/logger.server", () => ({ getLogger: () => ({ warn: vi.fn() }) }));

const id = "00000000-0000-4000-8000-000000000001";
const unitId = "00000000-0000-4000-8000-000000000002";
const createdAt = "2026-12-07T19:23:00.123456Z";
const summary = {
  id,
  reference: "RP-00001",
  locationLabel: "Unit B",
  reporterPersonId: id,
  category: "PLUMBING",
  urgency: "URGENT",
  state: "RECEIVED",
  createdAt,
};
const detail = {
  summary,
  description: "Water under the sink",
  entryPermission: false,
  media: [],
  allowedActions: ["CANCEL"],
  timeline: [{ id, type: "STATE_CHANGED", actorType: "OCCUPANT", createdAt, toState: "RECEIVED", media: [] }],
};

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(postBffAction).mockResolvedValue({ ok: true, body: detail });
});

describe("maintenance pages", () => {
  it("accepts the paginated summary and full request shapes", () => {
    expect(repairPageSchema.parse({ items: [summary], page: { page: 1, pageSize: 20, totalCount: 1 } }).items).toEqual([
      summary,
    ]);
    expect(repairDetailSchema.parse(detail)).toEqual(detail);
    expect(repairDetailSchema.safeParse({ ...detail, allowedActions: undefined }).success).toBe(false);
  });

  it("preserves only supported actions and keeps their server order", () => {
    const allowed = ["REOPEN", "SCHEDULE", "CHANGE_URGENCY", "CONFIRM", "constructor", "REOPEN", "CHANGE_URGENCY"];
    expect(supportedActions(allowed, "landlord")).toEqual(["REOPEN", "CHANGE_URGENCY", "CONFIRM"]);
    expect(supportedActions(allowed, "tenant")).toEqual(["REOPEN", "CONFIRM"]);
    expect(supportedActions([], "landlord")).toEqual([]);
  });

  it("uses distinct view paths and forwards pagination and locale", async () => {
    await fetchRepairs("tenant", 2, "fr-CA");
    await fetchRepairs("landlord", 3, "en-CA");
    await fetchRepair("tenant", id, "fr-CA");
    await fetchRepair("landlord", id, "en-CA");
    expect(vi.mocked(fetchBffPage).mock.calls.map(([, path, , options]) => [path, options])).toEqual([
      ["/pages/my-repairs", { language: "fr-CA", query: { page: "2" } }],
      ["/pages/repairs", { language: "en-CA", query: { page: "3" } }],
      [`/pages/my-repairs/${id}`, { language: "fr-CA" }],
      [`/pages/repairs/${id}`, { language: "en-CA" }],
    ]);
    await expect(fetchRepair("tenant", "not-an-id", "fr-CA")).rejects.toMatchObject({ code: "resource.not_found" });
    expect(fetchBffPage).toHaveBeenCalledTimes(4);
  });

  it("defaults invalid page inputs", () => {
    expect([undefined, "0", "2.5", "2147483648", ["2", "3"], "3"].map(parseRepairPage)).toEqual([1, 1, 1, 1, 1, 3]);
  });
});

describe("repair intake and transitions", () => {
  const intake = {
    unitId,
    category: "PLUMBING",
    urgency: "URGENT",
    description: " Water under the sink ",
    entryPermission: "no",
    room: " Kitchen ",
    availability: " ",
  };

  it.each([
    ["FIRE_SAFETY", "URGENT", true],
    ["ELECTRICAL", "URGENT", true],
    ["ELECTRICAL", "IMPORTANT", false],
    ["FIRE_SAFETY", "NORMAL", false],
    ["PLUMBING", "URGENT", false],
    ["", "URGENT", false],
    ["FIRE_SAFETY", "", false],
  ])("shows emergency guidance for %s with urgency %s: %s", (category, urgency, expected) => {
    expect(needsEmergencyGuidance(category, urgency)).toBe(expected);
  });

  it("lists only unique units from joined, binding tenant and occupant leases", () => {
    const eligible: TenantLease = { unitId, leaseId: id, role: "OCCUPANT", access: "ACTIVE", status: "SIGNED" };
    expect(
      repairLeases([
        { ...eligible, status: "ENDED" },
        { ...eligible, access: "PENDING" },
        { ...eligible, role: "GUARANTOR" },
        eligible,
        { ...eligible, role: "TENANT" },
      ]),
    ).toEqual([eligible]);
  });

  it("sends only the text intake fields and returns the confirmed ID", async () => {
    expect(await createRepair(form({ ...intake, mediaDocumentIds: id }), "fr-CA", [unitId])).toEqual({
      status: "done",
      id,
    });
    expect(postBffAction).toHaveBeenCalledWith(
      "repairs.create",
      "/actions/create-repair-request",
      {
        unitId,
        category: "PLUMBING",
        urgency: "URGENT",
        description: "Water under the sink",
        entryPermission: false,
        room: "Kitchen",
        availability: undefined,
      },
      "fr-CA",
    );
  });

  it("rejects an invalid description, unknown unit, and missing reason without posting", async () => {
    expect(await createRepair(form({ ...intake, description: "  short  " }), "fr-CA", [unitId])).toEqual({
      status: "invalid",
      field: "description",
    });
    expect(await createRepair(form(intake), "fr-CA", [])).toEqual({ status: "invalid", field: "unitId" });
    expect(await updateRepair("tenant", id, "REOPEN", form({ reason: " " }), "fr-CA")).toEqual({ status: "invalid" });
    expect(postBffAction).not.toHaveBeenCalled();
  });

  it("uses the separate note and reason payloads and tenant cancellation view", async () => {
    const input = form({ note: "  Replaced seal  ", reason: "  Duplicate  " });
    await updateRepair("landlord", id, "COMPLETE", input, "en-CA");
    await updateRepair("tenant", id, "CANCEL", input, "en-CA");
    await updateRepair("landlord", id, "CANCEL", input, "en-CA");
    await updateRepair("tenant", id, "CONFIRM", input, "en-CA");
    expect(vi.mocked(postBffAction).mock.calls).toEqual([
      ["repairs.complete", `/actions/complete-repair/${id}`, { note: "Replaced seal" }, "en-CA"],
      ["repairs.cancel", `/actions/cancel-repair/${id}?view=tenant`, { reason: "Duplicate" }, "en-CA"],
      ["repairs.cancel", `/actions/cancel-repair/${id}`, { reason: "Duplicate" }, "en-CA"],
      ["repairs.confirm", `/actions/confirm-repair/${id}`, {}, "en-CA"],
    ]);
  });

  it("does not report success for a refused mutation or mismatched response", async () => {
    vi.mocked(postBffAction).mockResolvedValueOnce({ ok: false, status: 403, code: undefined, message: "private" });
    expect(await updateRepair("tenant", id, "CONFIRM", form({}), "en-CA")).toEqual({ status: "forbidden" });
    vi.mocked(postBffAction).mockResolvedValueOnce({
      ok: true,
      body: { ...detail, summary: { ...summary, id: unitId } },
    });
    expect(await updateRepair("tenant", id, "CONFIRM", form({}), "en-CA")).toEqual({ status: "unconfirmed" });
  });

  it("posts only the new urgency and trimmed shared note to the urgency-specific endpoint", async () => {
    vi.mocked(postBffAction).mockResolvedValueOnce({
      ok: true,
      body: { ...detail, summary: { ...summary, urgency: "NORMAL" } },
    });
    const input = form({ urgency: "NORMAL", note: "  No active leak  ", reason: "Not part of this action" });
    expect(await updateRepair("landlord", id, "CHANGE_URGENCY", input, "fr-CA")).toEqual({ status: "done", id });
    expect(vi.mocked(postBffAction).mock.calls).toEqual([
      [
        "repairs.changeUrgency",
        `/actions/change-repair-urgency/${id}`,
        { urgency: "NORMAL", note: "No active leak" },
        "fr-CA",
      ],
    ]);
  });

  it.each<{ input: Record<string, string>; field: "urgency" | "note" }>([
    { input: { urgency: "HIGH", note: "Inspected" }, field: "urgency" },
    { input: { note: "Inspected" }, field: "urgency" },
    { input: { urgency: "NORMAL" }, field: "note" },
    { input: { urgency: "NORMAL", note: " \n " }, field: "note" },
  ])("rejects invalid $field before posting ($input)", async ({ input, field }) => {
    expect(await updateRepair("landlord", id, "CHANGE_URGENCY", form(input), "en-CA")).toEqual({
      status: "invalid",
      field,
    });
    expect(postBffAction).not.toHaveBeenCalled();
  });

  it("does not post an urgency change from the tenant view", async () => {
    const input = form({ urgency: "NORMAL", note: "No active leak" });
    expect(await updateRepair("tenant", id, "CHANGE_URGENCY", input, "en-CA")).toEqual({ status: "invalid" });
    expect(postBffAction).not.toHaveBeenCalled();
  });
});

describe("repair urgency rendering", () => {
  const sharedNote = "No active leak after inspection.";
  const changingUrgency = repairDetailSchema.parse({
    ...detail,
    allowedActions: ["CHANGE_URGENCY"],
    timeline: [
      {
        id,
        type: "URGENCY_CHANGED",
        actorType: "LANDLORD",
        createdAt,
        fromUrgency: "NORMAL",
        toUrgency: "URGENT",
        note: sharedNote,
        media: [],
      },
    ],
  });

  async function renderDetail(view: RepairView, repair = changingUrgency, chooseUrgency = false) {
    vi.mocked(fetchBffPage).mockResolvedValueOnce(repair);
    const element = await RepairDetailRoute({ view, id });
    if (chooseUrgency) vi.mocked(useState).mockReturnValueOnce(["CHANGE_URGENCY", vi.fn()]);
    return renderToStaticMarkup(
      createElement(NextIntlClientProvider, {
        locale: locale.current,
        messages: { repairs: repairs[locale.current] },
        timeZone: "America/Toronto",
        // biome-ignore lint/correctness/noChildrenProp: The provider requires children in its typed props; this test uses no JSX.
        children: element,
      }),
    );
  }

  it.each([
    ["en-CA", "Change urgency", "New urgency", "Shared note", "Urgency changed", "From Normal to Urgent"],
    [
      "fr-CA",
      "Modifier l’urgence",
      "Nouveau niveau d’urgence",
      "Note partagée",
      "Urgence modifiée",
      "De Normale à Urgente",
    ],
  ] as const)(
    "localizes the landlord form and shared timeline in %s",
    async (lang, action, label, note, event, change) => {
      locale.current = lang;
      const landlord = await renderDetail("landlord", changingUrgency, true);
      expect(landlord).toContain(`>${action}</button>`);
      expect(landlord).toContain(`>${label}<select`);
      expect(landlord).toMatch(/<select name="urgency"[^>]* required=""/);
      expect(landlord).toContain(`<option value="IMPORTANT">${repairs[lang].urgency.IMPORTANT}</option>`);
      expect(landlord).toContain(`<option value="NORMAL">${repairs[lang].urgency.NORMAL}</option>`);
      expect(landlord).not.toContain('<option value="URGENT"');
      expect(landlord).toContain(`for="repair-transition-text">${note}</label>`);
      expect(landlord).toMatch(/<textarea[^>]*required=""[^>]*aria-describedby="repair-urgency-note-hint"/);
      expect(landlord).toContain(repairs[lang].changeUrgency.noteHint);

      const tenant = await renderDetail("tenant");
      expect(tenant).not.toContain('value="CHANGE_URGENCY"');
      expect(tenant).not.toContain('name="urgency"');
      for (const html of [landlord, tenant]) {
        expect(html).toContain(event);
        expect(html).toContain(change);
        expect(html).toContain(sharedNote);
      }
    },
  );

  it("does not offer an urgency change when the backend omits it", async () => {
    locale.current = "en-CA";
    const html = await renderDetail("landlord", {
      ...changingUrgency,
      summary: { ...changingUrgency.summary, state: "CLOSED" },
      allowedActions: [],
    });
    expect(html).not.toContain('value="CHANGE_URGENCY"');
    expect(html).toContain("From Normal to Urgent");
  });
});
