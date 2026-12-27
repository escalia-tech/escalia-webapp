import { type ComponentProps, createElement, useEffect, useState } from "react";

import { createTranslator, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TenantLease } from "@/features/leases/schemas/leases.schema";
import { RepairIntakeForm } from "@/features/repairs/components/repair-forms";
import { RepairDetailRoute, RepairListRoute } from "@/features/repairs/components/repair-routes";
import {
  needsEmergencyGuidance,
  parseRepairPage,
  type RepairAction,
  type RepairDetail,
  type RepairLocation,
  type RepairView,
  repairDetailSchema,
  repairLeases,
  repairLocationsSchema,
  repairPageSchema,
  repairSuggestionsSchema,
  supportedActions,
} from "@/features/repairs/schemas/repairs.schema";
import {
  createRepair,
  fetchRepair,
  fetchRepairLocations,
  fetchRepairs,
  findRepairSuggestion,
  updateRepair,
} from "@/features/repairs/server/repairs.service";
import { fetchRightsGuide } from "@/features/rights/server/rights.service";
import { fetchEntryNotices } from "@/features/showings/server/showings.service";
import { ApplicationError } from "@/lib/observability/errors/application-error";
import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import enRepairs from "../../messages/en-CA/repairs.json";
import enShowings from "../../messages/en-CA/showings.json";
import frRepairs from "../../messages/fr-CA/repairs.json";
import frShowings from "../../messages/fr-CA/showings.json";

const { locale } = vi.hoisted(() => ({ locale: { current: "en-CA" as "en-CA" | "fr-CA" } }));
const repairs = { "en-CA": enRepairs, "fr-CA": frRepairs };
const showings = { "en-CA": enShowings, "fr-CA": frShowings };

vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  return { ...react, useEffect: vi.fn(react.useEffect), useState: vi.fn(react.useState) };
});
vi.mock("next-intl/server", () => ({
  getLocale: async () => locale.current,
  getTranslations: async (namespace: string) =>
    namespace === "repairs"
      ? createTranslator({ locale: locale.current, messages: repairs[locale.current] })
      : () => "",
}));
vi.mock("next/navigation", async (importOriginal) => {
  const navigation = await importOriginal<typeof import("next/navigation")>();
  return { ...navigation, useRouter: () => ({ refresh: vi.fn() }) };
});
vi.mock("@/components/layout/page-header", () => ({ PageHeader: () => null }));
vi.mock("@/features/leases/components/messages-panel", () => ({
  MessagesPanel: ({ leaseId }: { leaseId: string }) => createElement("section", { "data-thread-id": leaseId }),
}));
vi.mock("@/features/leases/server/messages.service", () => ({ fetchThreadConversation: vi.fn(async () => null) }));
vi.mock("@/features/leases/components/live-refresh", () => ({ LiveRefresh: () => null }));
vi.mock("@/features/leases/server/leases.service", () => ({ fetchTenantHome: vi.fn(), fetchTenantLeases: vi.fn() }));
vi.mock("@/features/rights/components/emergency-contacts", async () => {
  const { createElement } = await import("react");
  return {
    EmergencyContacts: ({ contacts }: { contacts: { id: string; label: string }[] }) =>
      createElement(
        "section",
        { "data-shared-emergency-contacts": contacts.map(({ id }) => id).join(",") },
        contacts.map(({ id, label }) => createElement("p", { key: id }, label)),
      ),
  };
});
vi.mock("@/features/rights/server/rights.service", () => ({ fetchRightsGuide: vi.fn() }));
vi.mock("@/features/showings/server/showings.service", () => ({ fetchEntryNotices: vi.fn() }));
vi.mock("@/features/repairs/server/repairs.actions", () => ({
  createRepairAction: vi.fn(),
  findRepairSuggestionAction: vi.fn(),
  updateRepairAction: vi.fn(),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: ComponentProps<"a">) => createElement("a", { href }, children),
}));
vi.mock("@/server/bff-pages/client", () => ({ fetchBffPage: vi.fn(), postBffAction: vi.fn() }));
vi.mock("@/lib/observability/logger/logger.server", () => ({ getLogger: () => ({ warn: vi.fn() }) }));

const id = "00000000-0000-4000-8000-000000000001";
const unitId = "00000000-0000-4000-8000-000000000002";
const suggestion = { id, reference: "RP-00001" };
const emergencyGuide = {
  audience: "TENANT" as const,
  language: "fr",
  articles: [],
  contacts: [
    {
      id: "emergency-911",
      group: "EMERGENCY" as const,
      label: "Danger immédiat",
      phone: "911",
      source: "https://www.quebec.ca/securite-situations-urgence",
      verifiedOn: "2026-12-04",
    },
  ],
};
const createdAt = "2026-12-07T19:23:00.123456Z";
const summary = {
  id,
  reference: "RP-00001",
  locationLabel: "Unit B",
  unitId,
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
const schedule = {
  visitStart: "2026-12-10T10:00",
  visitEnd: "2026-12-10T11:30",
  who: "  Plomberie ABC  ",
  confirmEntryNotice: "on",
};
const visit = {
  window: { start: "2026-12-10T15:00:00.000Z", end: "2026-12-10T16:30:00.000Z" },
  who: "Plomberie ABC",
};
const scheduledRepair = {
  ...detail,
  summary: { ...summary, state: "SCHEDULED" },
  timeline: [
    ...detail.timeline,
    { id: unitId, type: "STATE_CHANGED", actorType: "LANDLORD", createdAt, toState: "SCHEDULED", media: [], visit },
  ],
};

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchEntryNotices).mockResolvedValue([]);
  vi.mocked(postBffAction).mockResolvedValue({ ok: true, body: detail });
  vi.mocked(fetchRightsGuide).mockResolvedValue(emergencyGuide);
});

describe("maintenance pages", () => {
  it("accepts the paginated summary and full request shapes", () => {
    expect(repairPageSchema.parse({ items: [summary], page: { page: 1, pageSize: 20, totalCount: 1 } }).items).toEqual([
      summary,
    ]);
    expect(repairDetailSchema.parse(detail)).toEqual(detail);
    expect(repairDetailSchema.safeParse({ ...detail, allowedActions: undefined }).success).toBe(false);
  });

  it.each(["en-CA", "fr-CA"] as const)(
    "FR-MNT-02 AC-5: landlord and tenant repair screens do not show a lateness countdown in %s",
    async (lang) => {
      vi.mocked(fetchBffPage).mockResolvedValueOnce({
        items: [summary],
        page: { page: 1, pageSize: 20, totalCount: 1 },
      });
      const list = await renderList("landlord", lang);
      const landlordDetail = await renderDetail("landlord", repairDetailSchema.parse(detail));
      const tenantDetail = await renderDetail("tenant", repairDetailSchema.parse(detail));

      for (const screen of [list, landlordDetail, tenantDetail]) {
        expect(screen).not.toMatch(/en retard|overdue|countdown|late by/i);
      }
    },
  );

  it("shows the participant conversation returned with an authorized repair detail", async () => {
    const html = await renderDetail("tenant", repairDetailSchema.parse({ ...detail, threadId: id }));
    expect(html).toContain(`data-thread-id="${id}"`);
  });

  it("keeps the original video URL while exposing playback state and an optional ready copy", () => {
    const pending = repairDetailSchema.parse({
      ...detail,
      media: [
        {
          documentId: id,
          kind: "VIDEO",
          sha256: "a".repeat(64),
          downloadUrl: "https://files.test/original",
          playbackState: "PENDING",
        },
      ],
    });
    expect(pending.media[0]).toMatchObject({ downloadUrl: "https://files.test/original", playbackState: "PENDING" });
    expect(pending.media[0]?.playbackUrl).toBeUndefined();
    const ready = repairDetailSchema.parse({
      ...detail,
      media: [
        {
          documentId: id,
          kind: "VIDEO",
          sha256: "a".repeat(64),
          downloadUrl: "https://files.test/original",
          playbackState: "READY",
          playbackUrl: "https://files.test/playback",
        },
      ],
    });
    expect(ready.media[0]?.playbackUrl).toBe("https://files.test/playback");
  });

  it("preserves only supported actions and keeps their server order", () => {
    const allowed = ["REOPEN", "SCHEDULE", "CHANGE_URGENCY", "CONFIRM", "constructor", "REOPEN", "CHANGE_URGENCY"];
    expect(supportedActions(allowed, "landlord")).toEqual(["REOPEN", "SCHEDULE", "CHANGE_URGENCY", "CONFIRM"]);
    expect(supportedActions(allowed, "tenant")).toEqual(["REOPEN", "CONFIRM"]);
    expect(supportedActions([], "landlord")).toEqual([]);
  });

  it("uses distinct view paths and forwards pagination and locale", async () => {
    await fetchRepairs("tenant", 2, "fr-CA");
    await fetchRepairs("landlord", 3, "en-CA");
    await fetchRepair("tenant", id, "fr-CA");
    await fetchRepair("landlord", id, "en-CA");
    expect(vi.mocked(fetchBffPage).mock.calls.map(([, path, , options]) => [path, options])).toEqual([
      ["/pages/my-repairs", { language: "fr-CA", query: { page: "2", pageSize: "20" } }],
      ["/pages/repairs", { language: "en-CA", query: { page: "3", pageSize: "20" } }],
      [`/pages/my-repairs/${id}`, { language: "fr-CA" }],
      [`/pages/repairs/${id}`, { language: "en-CA" }],
    ]);
    await expect(fetchRepair("tenant", "not-an-id", "fr-CA")).rejects.toMatchObject({ code: "resource.not_found" });
    expect(fetchBffPage).toHaveBeenCalledTimes(4);
  });

  it("loads validated resident repair locations from the BFF", async () => {
    const locations = {
      items: [{ kind: "COMMON_AREA", id: unitId, buildingId: id, label: "Laundry room · 123 Main" }],
    } as const;
    vi.mocked(fetchBffPage).mockResolvedValueOnce(locations);

    expect(await fetchRepairLocations("fr-CA")).toEqual(locations);
    expect(fetchBffPage).toHaveBeenCalledWith("repairs.locations", "/pages/my-repair-locations", expect.anything(), {
      language: "fr-CA",
    });
    expect(repairLocationsSchema.parse(locations)).toEqual(locations);
    expect(repairLocationsSchema.safeParse({ items: [{ ...locations.items[0], kind: "OTHER" }] }).success).toBe(false);
  });

  it.each([{ unitId }, { commonAreaId: unitId }])("looks up a suggestion with only %j", async (location) => {
    const query = { category: "PLUMBING", ...location };
    vi.mocked(fetchBffPage).mockResolvedValueOnce({ items: [suggestion] });

    await expect(findRepairSuggestion(query, "fr-CA")).resolves.toEqual(suggestion);
    expect(fetchBffPage).toHaveBeenCalledExactlyOnceWith(
      "repairs.suggestions",
      "/pages/my-repair-suggestions",
      repairSuggestionsSchema,
      { language: "fr-CA", query },
    );
  });

  it.each([
    { category: "PLUMBING" },
    { category: "PLUMBING", unitId, commonAreaId: id },
    { category: "PLUMBING", unitId: "not-an-id" },
    { category: "", unitId },
  ])("does not send an invalid suggestion query: %j", async (query) => {
    await expect(findRepairSuggestion(query, "en-CA")).resolves.toBeNull();
    expect(fetchBffPage).not.toHaveBeenCalled();
  });

  it("validates zero or one suggestion and treats empty results and BFF failures alike", async () => {
    expect(repairSuggestionsSchema.parse({ items: [] })).toEqual({ items: [] });
    expect(repairSuggestionsSchema.parse({ items: [suggestion] })).toEqual({ items: [suggestion] });
    expect(repairSuggestionsSchema.safeParse({ items: [suggestion, { ...suggestion, id: unitId }] }).success).toBe(
      false,
    );
    expect(repairSuggestionsSchema.safeParse({ items: [{ ...suggestion, reference: "unexpected" }] }).success).toBe(
      false,
    );
    vi.mocked(fetchBffPage)
      .mockResolvedValueOnce({ items: [] })
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockRejectedValueOnce(new ApplicationError("auth.unauthenticated", "Sign in"));
    const query = { category: "PLUMBING", unitId };
    for (let i = 0; i < 3; i++) {
      await expect(findRepairSuggestion(query, "en-CA")).resolves.toBeNull();
    }
  });

  it("maps repair-location loading failures to safe form results", async () => {
    vi.mocked(fetchBffPage).mockRejectedValueOnce(new ApplicationError("auth.unauthenticated", "Sign in"));
    const validIntake = {
      location: `UNIT:${unitId}`,
      category: "PLUMBING",
      urgency: "NORMAL",
      description: "Water under the sink.",
      entryPermission: "no",
    };
    expect(await createRepair(form(validIntake), "fr-CA")).toEqual({ status: "unauthenticated" });
    vi.mocked(fetchBffPage).mockRejectedValueOnce(new Error("unavailable"));
    expect(await createRepair(form(validIntake), "fr-CA")).toEqual({ status: "unavailable" });
    expect(postBffAction).not.toHaveBeenCalled();
  });

  it("defaults invalid page inputs", () => {
    expect([undefined, "0", "2.5", "2147483648", ["2", "3"], "3"].map(parseRepairPage)).toEqual([1, 1, 1, 1, 1, 3]);
  });
});

describe("repair intake and transitions", () => {
  const intake = {
    location: `UNIT:${unitId}`,
    category: "PLUMBING",
    urgency: "URGENT",
    description: " Water under the sink ",
    entryPermission: "no",
    room: " Kitchen ",
    availability: " ",
  };

  it.each([
    ["HEATING", "URGENT", true],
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
    vi.mocked(fetchBffPage).mockResolvedValueOnce({
      items: [{ kind: "UNIT", id: unitId, buildingId: id, label: "Unit B" }],
    });
    expect(await createRepair(form({ ...intake, mediaDocumentIds: id }), "fr-CA")).toEqual({
      status: "done",
      id,
    });
    expect(postBffAction).toHaveBeenCalledWith(
      "repairs.create",
      "/actions/create-repair-request?view=tenant",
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

  it("FR-MNT-01 AC-4, AC-8: sends the finished uploads once each, and the private notes of a unit", async () => {
    vi.mocked(fetchBffPage).mockResolvedValueOnce({
      items: [{ kind: "UNIT", id: unitId, buildingId: id, label: "Unit B" }],
    });
    const input = form({ ...intake, petNotes: " Un chat ", accessNotes: " Code 4512 " });
    input.append("media", id);
    input.append("media", id);
    input.append("media", unitId);
    expect(await createRepair(input, "fr-CA")).toEqual({ status: "done", id });
    expect(postBffAction).toHaveBeenCalledWith(
      "repairs.create",
      "/actions/create-repair-request?view=tenant",
      expect.objectContaining({ petNotes: "Un chat", accessNotes: "Code 4512", mediaDocumentIds: [id, unitId] }),
      "fr-CA",
    );
    const tooMany = form(intake);
    for (let index = 0; index < 8; index++) tooMany.append("media", `00000000-0000-4000-8000-00000000001${index}`);
    expect(await createRepair(tooMany, "fr-CA")).toEqual({ status: "invalid", field: "media" });
  });

  it("rejects an invalid description, unknown unit, and missing reason without posting", async () => {
    expect(await createRepair(form({ ...intake, description: "  short  " }), "fr-CA")).toEqual({
      status: "invalid",
      field: "description",
    });
    vi.mocked(fetchBffPage).mockResolvedValueOnce({ items: [] });
    expect(await createRepair(form(intake), "fr-CA")).toEqual({ status: "invalid", field: "location" });
    expect(await updateRepair("tenant", id, "REOPEN", form({ reason: " " }), "fr-CA")).toEqual({ status: "invalid" });
    expect(postBffAction).not.toHaveBeenCalled();
  });

  it("posts a common-area request only when that area is in the caller's current location list", async () => {
    vi.mocked(fetchBffPage).mockResolvedValueOnce({
      items: [{ kind: "COMMON_AREA", id: unitId, buildingId: id, label: "Laundry room · 123 Main" }],
    });
    const input = form({
      location: `COMMON_AREA:${unitId}`,
      category: "COMMON_AREAS",
      urgency: "NORMAL",
      description: "The laundry room door sticks.",
    });

    expect(await createRepair(input, "en-CA")).toEqual({ status: "done", id });
    expect(postBffAction).toHaveBeenCalledWith(
      "repairs.create",
      "/actions/create-repair-request?view=tenant",
      {
        commonAreaId: unitId,
        entryPermission: false,
        category: "COMMON_AREAS",
        urgency: "NORMAL",
        description: "The laundry room door sticks.",
      },
      "en-CA",
    );

    vi.mocked(fetchBffPage).mockResolvedValueOnce({ items: [] });
    expect(await createRepair(input, "en-CA")).toEqual({ status: "invalid", field: "location" });
    expect(postBffAction).toHaveBeenCalledTimes(1);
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
      ["repairs.cancel", `/actions/cancel-repair/${id}?view=landlord`, { reason: "Duplicate" }, "en-CA"],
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

  it.each([
    [404, "notFound"],
    [409, "refused"],
  ] as const)("maps a core %i refusal to %s", async (status, expected) => {
    vi.mocked(postBffAction).mockResolvedValueOnce({
      ok: false,
      status,
      code: undefined,
      message: "private",
    });
    expect(await updateRepair("tenant", id, "CONFIRM", form({}), "en-CA")).toEqual({ status: expected });
  });

  it("maps an unauthenticated and an unavailable exception to safe mutation failures", async () => {
    vi.mocked(postBffAction).mockRejectedValueOnce(new ApplicationError("auth.unauthenticated", "Sign in"));
    expect(await updateRepair("tenant", id, "CONFIRM", form({}), "en-CA")).toEqual({ status: "unauthenticated" });
    vi.mocked(postBffAction).mockRejectedValueOnce(new Error("private upstream detail"));
    expect(await updateRepair("tenant", id, "CONFIRM", form({}), "en-CA")).toEqual({ status: "unavailable" });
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

  it("schedules a visit with Québec winter instants, explicit confirmation and an optional trimmed note", async () => {
    vi.mocked(postBffAction).mockResolvedValueOnce({ ok: true, body: scheduledRepair });
    const input = form({ ...schedule, note: "  Check the seal  ", entryPermission: "yes" });
    expect(await updateRepair("landlord", id, "SCHEDULE", input, "fr-CA")).toEqual({ status: "done", id });
    expect(postBffAction).toHaveBeenCalledWith(
      "repairs.schedule",
      `/actions/schedule-repair/${id}`,
      { visit, note: "Check the seal", confirmEntryNotice: true },
      "fr-CA",
    );
  });

  it("sends the explicit tenant permission confirmation only when checked", async () => {
    const input = form({ ...schedule, confirmTenantPermission: "on" });
    expect(await updateRepair("landlord", id, "SCHEDULE", input, "en-CA")).toEqual({ status: "done", id });
    expect(postBffAction).toHaveBeenCalledWith(
      "repairs.schedule",
      `/actions/schedule-repair/${id}`,
      { visit, confirmEntryNotice: true, confirmTenantPermission: true },
      "en-CA",
    );
  });

  it("converts Québec summer time and omits a blank note", async () => {
    const input = form({ ...schedule, visitStart: "2026-07-10T10:00", visitEnd: "2026-07-10T11:30", note: " " });
    expect(await updateRepair("landlord", id, "SCHEDULE", input, "en-CA")).toEqual({ status: "done", id });
    expect(postBffAction).toHaveBeenCalledWith(
      "repairs.schedule",
      `/actions/schedule-repair/${id}`,
      {
        visit: { ...visit, window: { start: "2026-07-10T14:00:00.000Z", end: "2026-07-10T15:30:00.000Z" } },
        confirmEntryNotice: true,
      },
      "en-CA",
    );
  });

  it.each([
    ["visitStart", "2026-02-30T10:00"],
    ["visitStart", "2026-03-08T02:30"],
    ["visitStart", "2026-12-10T10:00Z"],
    ["visitEnd", "2026-12-10T10:00"],
    ["visitEnd", "2026-12-10T09:59"],
    ["who", " "],
    ["who", "x".repeat(201)],
    ["confirmEntryNotice", "false"],
  ] as const)("rejects invalid schedule field %s without posting", async (field, value) => {
    const input = form({ ...schedule, [field]: value });
    expect(await updateRepair("landlord", id, "SCHEDULE", input, "en-CA")).toEqual({ status: "invalid", field });
    expect(postBffAction).not.toHaveBeenCalled();
  });

  it("rejects an unchecked notice even with entry permission and does not schedule from the tenant view", async () => {
    const noConfirmation = form({ ...schedule, entryPermission: "yes" });
    noConfirmation.delete("confirmEntryNotice");
    expect(await updateRepair("landlord", id, "SCHEDULE", noConfirmation, "en-CA")).toEqual({
      status: "invalid",
      field: "confirmEntryNotice",
    });
    expect(await updateRepair("tenant", id, "SCHEDULE", form(schedule), "en-CA")).toEqual({ status: "invalid" });
    expect(postBffAction).not.toHaveBeenCalled();
  });
});

async function renderDetail(view: RepairView, repair: RepairDetail, selected?: RepairAction) {
  vi.mocked(fetchBffPage).mockResolvedValueOnce(repair);
  const element = await RepairDetailRoute({ view, id });
  if (selected) vi.mocked(useState).mockReturnValueOnce([selected, vi.fn()]);
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: locale.current,
      messages: { repairs: repairs[locale.current], showings: showings[locale.current] },
      timeZone: "America/Toronto",
      // biome-ignore lint/correctness/noChildrenProp: The provider requires children in its typed props; this test uses no JSX.
      children: element,
    }),
  );
}

function renderIntake(
  locations: RepairLocation[],
  lang: "en-CA" | "fr-CA" = "en-CA",
  suggestAction: ComponentProps<typeof RepairIntakeForm>["suggestAction"] = async () => null,
) {
  locale.current = lang;
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: lang,
      messages: { repairs: repairs[lang] },
      timeZone: "America/Toronto",
      // biome-ignore lint/correctness/noChildrenProp: The provider requires children in its typed props; this test uses no JSX.
      children: createElement(RepairIntakeForm, {
        locations,
        submit: async (): Promise<{ status: "idle" }> => ({ status: "idle" }),
        suggestAction,
      }),
    }),
  );
}

async function renderList(view: RepairView, lang: "en-CA" | "fr-CA" = "en-CA") {
  locale.current = lang;
  const element = await RepairListRoute({ view, page: 1 });
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: lang,
      messages: { repairs: repairs[lang] },
      timeZone: "America/Toronto",
      // biome-ignore lint/correctness/noChildrenProp: The provider requires children in its typed props; this test uses no JSX.
      children: element,
    }),
  );
}

const emptyRepairPage = { items: [], page: { page: 1, pageSize: 20, totalCount: 0 } };

describe("repair list route", () => {
  it("loads and renders a resident's common-area locations for intake", async () => {
    vi.mocked(fetchBffPage)
      .mockResolvedValueOnce(emptyRepairPage)
      .mockResolvedValueOnce({
        items: [{ kind: "COMMON_AREA", id: unitId, buildingId: id, label: "Buanderie · Bâtiment A" }],
      });

    const html = await renderList("tenant", "fr-CA");
    expect(html).toContain("Buanderie · Bâtiment A");
    expect(html).toContain("Buanderie · Bâtiment A");
  });

  it("FR-TEN-06 AC-5: the repair emergency screen uses the rights guide's shared contacts", async () => {
    vi.mocked(fetchBffPage)
      .mockResolvedValueOnce(emptyRepairPage)
      .mockResolvedValueOnce({ items: [{ kind: "UNIT", id: unitId, buildingId: id, label: "Unit 2" }] });
    vi.mocked(useState)
      .mockReturnValueOnce([`UNIT:${unitId}`, vi.fn()])
      .mockReturnValueOnce(["FIRE_SAFETY", vi.fn()])
      .mockReturnValueOnce(["URGENT", vi.fn()]);

    const html = await renderList("tenant", "fr-CA");
    expect(fetchRightsGuide).toHaveBeenCalledWith("TENANT", "fr-CA");
    expect(html).toContain('data-shared-emergency-contacts="emergency-911"');
    expect(html).toContain("Danger immédiat");
    expect(html).toContain('href="/droits/tenant-repairs#une-reparation-urgente"');
    expect(html).toContain('href="/droits/tenant-repairs#un-logement-impropre-a-lhabitation"');
  });

  it("uses English section anchors for the emergency guide links", async () => {
    vi.mocked(fetchBffPage)
      .mockResolvedValueOnce(emptyRepairPage)
      .mockResolvedValueOnce({ items: [{ kind: "UNIT", id: unitId, buildingId: id, label: "Unit 2" }] });
    vi.mocked(useState)
      .mockReturnValueOnce([`UNIT:${unitId}`, vi.fn()])
      .mockReturnValueOnce(["ELECTRICAL", vi.fn()])
      .mockReturnValueOnce(["URGENT", vi.fn()]);

    const html = await renderList("tenant", "en-CA");
    expect(html).toContain('href="/droits/tenant-repairs#an-urgent-repair"');
    expect(html).toContain('href="/droits/tenant-repairs#a-dwelling-unfit-for-habitation"');
  });

  it("shows a quiet empty state when the resident has no eligible locations", async () => {
    vi.mocked(fetchBffPage).mockResolvedValueOnce(emptyRepairPage).mockResolvedValueOnce({ items: [] });

    expect(await renderList("tenant")).toContain("No unit or common area is available for a new request.");
  });

  it("shows a retryable warning for unavailable or duplicate locations", async () => {
    vi.mocked(fetchBffPage).mockResolvedValueOnce(emptyRepairPage).mockRejectedValueOnce(new Error("unavailable"));
    expect(await renderList("tenant")).toContain("The locations could not be loaded.");

    vi.mocked(fetchBffPage)
      .mockResolvedValueOnce(emptyRepairPage)
      .mockResolvedValueOnce({
        items: [
          { kind: "UNIT", id: unitId, buildingId: id, label: "Unit 2" },
          { kind: "UNIT", id: unitId, buildingId: id, label: "Unit 2" },
        ],
      });
    expect(await renderList("tenant")).toContain("The locations could not be loaded.");
  });

  it("renders the landlord list without requesting tenant locations", async () => {
    vi.mocked(fetchBffPage).mockResolvedValueOnce(emptyRepairPage);

    expect(await renderList("landlord")).toContain("No requests on this page");
    expect(fetchBffPage).toHaveBeenCalledTimes(1);
  });
});

describe("repair intake rendering", () => {
  const unitLocation: RepairLocation = { kind: "UNIT", id: unitId, buildingId: id, label: "Bâtiment A · 2" };
  const commonAreaLocation: RepairLocation = {
    kind: "COMMON_AREA",
    id: unitId,
    buildingId: id,
    label: "Buanderie · Bâtiment A",
  };

  it("offers resident locations and unit-only entry fields", () => {
    const html = renderIntake([unitLocation]);
    expect(html).toContain(`name="location" value="UNIT:${unitId}"`);
    expect(html).toContain('role="combobox"');
    expect(html).toContain('name="urgency"');
    expect(html).toContain('name="entryPermission"');
    expect(html).toContain('name="room"');
  });

  it("keeps common-area intake reporter-oriented and omits unit entry fields", () => {
    const html = renderIntake([commonAreaLocation], "fr-CA");
    expect(html).toContain(`name="location" value="COMMON_AREA:${unitId}"`);
    expect(html).toContain('role="combobox"');
    expect(html).toContain("Buanderie · Bâtiment A");
    expect(html).not.toContain('name="entryPermission"');
    expect(html).not.toContain('name="room"');
    expect(html).not.toContain('name="availability"');
  });

  it.each([
    ["en-CA", "View request RP-00001"],
    ["fr-CA", "Consulter la demande RP-00001"],
  ] as const)("shows a localized optional link and keeps the form available in %s", (lang, link) => {
    vi.mocked(useState)
      .mockReturnValueOnce([`UNIT:${unitId}`, vi.fn()])
      .mockReturnValueOnce(["PLUMBING", vi.fn()])
      .mockReturnValueOnce(["", vi.fn()])
      .mockReturnValueOnce([false, vi.fn()])
      .mockReturnValueOnce([false, vi.fn()])
      .mockReturnValueOnce([false, vi.fn()])
      .mockReturnValueOnce([suggestion, vi.fn()]);
    const html = renderIntake([unitLocation], lang);
    expect(html).toContain('role="status"');
    expect(html).toContain(repairs[lang].intake.suggestionHint);
    expect(html).toContain(`<a href="/tenant/repairs/${id}">${link}</a>`);
    expect(html).toContain('type="submit"');
    expect(html).not.toContain('<fieldset disabled=""');
  });

  it("starts only with both selections and ignores a late result after changing selection", async () => {
    let resolveOldResponse!: (value: typeof suggestion) => void;
    const oldResponse = new Promise<typeof suggestion>((resolve) => {
      resolveOldResponse = resolve;
    });
    const suggest = vi.fn().mockReturnValueOnce(oldResponse).mockResolvedValueOnce(suggestion);
    const oldResult = vi.fn();
    const currentResult = vi.fn();
    const cleanups: (() => void)[] = [];
    vi.mocked(useEffect).mockImplementation((effect, dependencies) => {
      if (!dependencies?.includes(suggest)) return;
      const cleanup = effect();
      if (cleanup) cleanups.push(cleanup);
    });

    renderIntake([unitLocation], "en-CA", suggest);
    expect(suggest).not.toHaveBeenCalled();
    vi.mocked(useState)
      .mockReturnValueOnce(["", vi.fn()])
      .mockReturnValueOnce(["PLUMBING", vi.fn()])
      .mockReturnValueOnce(["", vi.fn()])
      .mockReturnValueOnce([false, vi.fn()])
      .mockReturnValueOnce([false, vi.fn()])
      .mockReturnValueOnce([false, vi.fn()]);
    renderIntake([unitLocation, commonAreaLocation], "en-CA", suggest);
    expect(suggest).not.toHaveBeenCalled();

    const select = (location: RepairLocation, category: string, setter: typeof oldResult) => {
      vi.mocked(useState)
        .mockReturnValueOnce([`${location.kind}:${location.id}`, vi.fn()])
        .mockReturnValueOnce([category, vi.fn()])
        .mockReturnValueOnce(["", vi.fn()])
        .mockReturnValueOnce([false, vi.fn()])
        .mockReturnValueOnce([false, vi.fn()])
        .mockReturnValueOnce([false, vi.fn()])
        .mockReturnValueOnce([null, setter]);
      const html = renderIntake([location], "en-CA", suggest);
      expect(html).not.toContain(suggestion.reference);
      expect(html).toContain('type="submit"');
      expect(html).not.toContain('<fieldset disabled=""');
    };
    select(unitLocation, "PLUMBING", oldResult);
    expect(suggest).toHaveBeenNthCalledWith(1, { category: "PLUMBING", unitId });
    expect(cleanups).toHaveLength(1);
    cleanups[0]?.();
    select(commonAreaLocation, "HEATING", currentResult);
    expect(suggest).toHaveBeenNthCalledWith(2, { category: "HEATING", commonAreaId: unitId });
    await Promise.resolve();
    expect(currentResult).toHaveBeenCalledWith(suggestion);
    resolveOldResponse({ ...suggestion, reference: "RP-00002" });
    await oldResponse;
    expect(oldResult).not.toHaveBeenCalled();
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
      const landlord = await renderDetail("landlord", changingUrgency, "CHANGE_URGENCY");
      expect(landlord).toContain(`>${action}</button>`);
      expect(landlord).toContain(`>${label}<select`);
      expect(landlord).toMatch(/<select name="urgency"[^>]* required=""/);
      expect(landlord).toContain(`<option value="IMPORTANT">${repairs[lang].urgency.IMPORTANT}</option>`);
      expect(landlord).toContain(`<option value="NORMAL">${repairs[lang].urgency.NORMAL}</option>`);
      expect(landlord).not.toContain('<option value="URGENT"');
      expect(landlord).toContain(`for="repair-transition-text">${note}</label>`);
      expect(landlord).toMatch(/<textarea[^>]*required=""[^>]*aria-describedby="repair-urgency-note-hint"/);
      expect(landlord).toContain(repairs[lang].changeUrgency.noteHint);

      const tenant = await renderDetail("tenant", changingUrgency);
      expect(tenant).not.toContain('value="CHANGE_URGENCY"');
      expect(tenant).not.toContain('name="urgency"');
      for (const html of [landlord, tenant]) {
        expect(html).toContain(event);
        expect(html).toContain(change);
        expect(html).toContain(sharedNote);
      }
    },
  );

  it("uses a ready playback copy but keeps the original video download while conversion is pending", async () => {
    locale.current = "en-CA";
    const pending = repairDetailSchema.parse({
      ...detail,
      media: [
        {
          documentId: id,
          kind: "VIDEO",
          sha256: "a".repeat(64),
          downloadUrl: "https://files.test/original",
          playbackState: "PENDING",
        },
      ],
    });
    const html = await renderDetail("tenant", pending);
    expect(html).toContain("Preparing video for playback…");
    expect(html).toContain('src="https://files.test/original"');
    expect(html).toContain('href="https://files.test/original" download=""');
    const ready = repairDetailSchema.parse({
      ...pending,
      media: [
        {
          ...pending.media[0],
          playbackState: "READY",
          playbackUrl: "https://files.test/playback",
        },
      ],
    });
    expect(await renderDetail("tenant", ready)).toContain('src="https://files.test/playback"');
  });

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

describe("repair schedule rendering", () => {
  it.each([
    ["en-CA", "Schedule a visit", "Visit window:", "Visitor: Plomberie ABC"],
    ["fr-CA", "Planifier une visite", "Plage de visite :", "Visiteur : Plomberie ABC"],
  ] as const)(
    "renders scheduling only for landlords and the visit for both views in %s",
    async (lang, action, windowLabel, visitor) => {
      locale.current = lang;
      const schedulable = repairDetailSchema.parse({
        ...detail,
        entryPermission: true,
        availability: "Weekdays, 9 a.m. to noon",
        allowedActions: ["SCHEDULE"],
      });
      const html = await renderDetail("landlord", schedulable, "SCHEDULE");
      expect(html).toContain(`>${action}</button>`);
      expect(html).toContain(repairs[lang].fields.visitStart);
      expect(html).toContain(repairs[lang].fields.visitEnd);
      expect(html).toContain(repairs[lang].fields.who);
      expect(html).toContain(repairs[lang].schedule.noticeHint);
      expect(html).toContain(repairs[lang].schedule.confirmNotice);
      expect(html.replaceAll("&#x27;", "'")).toContain(repairs[lang].schedule.permissionHint);
      expect(html).toContain("Weekdays, 9 a.m. to noon");
      expect(html.replaceAll("&#x27;", "'")).toContain(repairs[lang].schedule.confirmTenantPermission);
      expect(html).toMatch(/<input(?=[^>]*name="confirmTenantPermission")(?=[^>]*type="checkbox")[^>]*>/);
      const [confirmation] = html.match(/<input[^>]*name="confirmEntryNotice"[^>]*>/) ?? [];
      expect(confirmation).toContain('type="checkbox"');
      expect(confirmation).toContain('required=""');
      expect(confirmation).not.toContain('checked=""');
      expect(await renderDetail("tenant", schedulable)).not.toContain('value="SCHEDULE"');

      const scheduled = repairDetailSchema.parse(scheduledRepair);
      const formatter = new Intl.DateTimeFormat(lang, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/Toronto",
      });
      for (const view of ["landlord", "tenant"] as const) {
        const timeline = await renderDetail(view, scheduled);
        expect(timeline).not.toContain('value="SCHEDULE"');
        expect(timeline).toContain(windowLabel);
        expect(timeline).toContain(visitor);
        for (const instant of Object.values(visit.window)) {
          expect(timeline).toContain(`<time dateTime="${instant}">${formatter.format(new Date(instant))}</time>`);
        }
      }
    },
  );

  it.each(["en-CA", "fr-CA"] as const)(
    "shows the linked permission notice from the tenant repair view in %s",
    async (lang) => {
      locale.current = lang;
      vi.mocked(fetchEntryNotices).mockResolvedValueOnce([
        {
          id,
          unitLabel: "Unit 2",
          type: "REPAIR",
          reason: "Repair RP-00001",
          who: "Plomberie ABC",
          landlordPresent: false,
          windows: [{ start: visit.window.start, end: visit.window.end }],
          state: "SENT",
          sentAt: createdAt,
          acknowledged: false,
          agreementFor: [],
          canAgree: false,
          repairRequestId: id,
          tenantPermissionApplied: true,
        },
      ]);
      const html = await renderDetail("tenant", repairDetailSchema.parse(detail));
      expect(html).toContain(`id="entry-notice-${id}"`);
      expect(html.replaceAll("&#x27;", "'")).toContain(showings[lang].tenant.permissionApplied);
      expect(html).toContain("Repair RP-00001");
    },
  );

  it.each(["en-CA", "fr-CA"] as const)(
    "shows a recoverable state when the entry notice lookup fails for an active unit repair in %s",
    async (lang) => {
      locale.current = lang;
      vi.mocked(fetchEntryNotices).mockRejectedValueOnce(new Error("BFF unavailable"));
      const activeRepair = repairDetailSchema.parse({
        ...detail,
        summary: { ...summary, state: "SCHEDULED", unitId },
      });

      const html = await renderDetail("tenant", activeRepair);

      expect(html).toContain(repairs[lang].entryNoticeUnavailable);
      expect(html).toContain(repairs[lang].retry);
      expect(html).toContain(`href="/tenant/repairs/${id}"`);
    },
  );

  it("does not show a warning when an active unit repair has no linked entry notice", async () => {
    vi.mocked(fetchEntryNotices).mockResolvedValueOnce([]);
    const activeRepair = repairDetailSchema.parse({
      ...detail,
      summary: { ...summary, state: "IN_PROGRESS", unitId },
    });

    const html = await renderDetail("tenant", activeRepair);

    expect(html).not.toContain(repairs["en-CA"].entryNoticeUnavailable);
  });

  it("does not ask for unit-entry notice confirmation when scheduling a common area", async () => {
    locale.current = "en-CA";
    const commonArea = repairDetailSchema.parse({
      ...detail,
      summary: { ...summary, unitId: null, commonAreaId: unitId },
      allowedActions: ["SCHEDULE"],
    });
    const html = await renderDetail("landlord", commonArea, "SCHEDULE");

    expect(html).not.toContain(repairs["en-CA"].schedule.noticeHint);
    expect(html).not.toMatch(/<input[^>]*name="confirmEntryNotice"[^>]*type="checkbox"/);
    expect(html).toMatch(/<input[^>]*type="hidden"[^>]*name="confirmEntryNotice"[^>]*value="on"/);
  });
});
