import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TenantNotices } from "@/features/notices/components/tenant-notices";
import {
  isId,
  noticeListSchema,
  noticeProblem,
  parseCorrection,
  parseNotice,
  tenantNoticeListSchema,
} from "@/features/notices/schemas/notices.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "fr-CA",
  getTranslations: async () => (key: string) => key,
  getFormatter: async () => ({ dateTime: () => "" }),
}));
vi.mock("@/server/config/env", () => ({ getServerEnv: () => ({ bffBaseUrl: "http://bff.test" }) }));
vi.mock("@/components/legal/rights-link", () => ({ RightsLink: () => null }));

const BUILDING = "0197a000-0000-7000-8000-000000000001";
const NOTICE = "0197a000-0000-7000-8000-000000000009";
const UNIT = "0197a000-0000-7000-8000-000000000005";
const answer = (status: number, body: unknown) =>
  vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify(body), { status }));
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};
const valid = { type: "WORKS", title: "Toiture", body: "Travaux sur le toit" };
const notice = {
  id: NOTICE,
  buildingId: BUILDING,
  type: "WORKS",
  urgent: false,
  title: "Toiture",
  body: "Travaux",
  status: "PUBLISHED",
  pinned: false,
  corrections: [],
  recipientCount: 4,
  readCount: 1,
};
const tenantNotice = (opened: boolean) => ({
  id: NOTICE,
  type: "WORKS",
  urgent: true,
  title: "Toiture",
  body: "Travaux",
  pinned: false,
  publishedAt: "2027-01-12T15:00:00Z",
  cancelled: false,
  corrections: [],
  opened,
});

describe("building notices (FR-COM-03)", () => {
  beforeEach(() => {
    revalidatePath.mockClear();
    vi.unstubAllGlobals();
  });

  it("reads the lists of the landlord and of the tenant", () => {
    expect(noticeListSchema.parse({ items: [notice] }).items[0]?.readCount).toBe(1);
    expect(tenantNoticeListSchema.safeParse({ items: [{ id: NOTICE }] }).success).toBe(false);
    expect(
      tenantNoticeListSchema.parse({ items: [{ ...tenantNotice(false), entryNoticeId: NOTICE }] }).items[0]
        ?.entryNoticeId,
    ).toBe(NOTICE);
    expect(isId(NOTICE)).toBe(true);
    expect(isId("nope")).toBe(false);
  });

  it("links the tenant to their own unit entry notice", async () => {
    const notices = tenantNoticeListSchema.parse({ items: [{ ...tenantNotice(false), entryNoticeId: NOTICE }] }).items;
    const html = renderToStaticMarkup(await TenantNotices({ notices }));
    expect(html).toContain(`href="#entry-notice-${NOTICE}"`);
    expect(html).toContain("entryNoticeLink");
  });

  it("reads the publish form, with optional parts left null", () => {
    const parsed = parseNotice(form({ ...valid, urgent: "on", publishAt: "2027-02-01T10:00" }));
    expect(parsed.ok && parsed.body).toMatchObject({
      type: "WORKS",
      urgent: true,
      pinned: false,
      instructions: null,
      titleEn: null,
      periodStart: null,
      entryRequired: false,
    });
    expect(parsed.ok && parsed.body.publishAt).toMatch(/^2027-02-01T/);
  });

  it("FR-COM-03 AC-2: requires per-unit entry notices when selected, and infers them for pest and safety visits", () => {
    const selected = parseNotice(
      form({ ...valid, entryRequired: "on", periodStart: "2027-02-01T10:00", periodEnd: "2027-02-01T11:00" }),
    );
    expect(selected.ok && selected.body.entryRequired).toBe(true);
    expect(parseNotice(form({ ...valid, entryRequired: "on" }))).toEqual({ ok: false, reason: "period" });
    const pest = parseNotice(
      form({
        ...valid,
        type: "PEST_TREATMENT",
        periodStart: "2027-02-01T10:00",
        periodEnd: "2027-02-01T11:00",
      }),
    );
    expect(pest.ok && pest.body.entryRequired).toBe(true);
  });

  it("refuses what the core would refuse", () => {
    expect(parseNotice(form({ ...valid, type: "NOPE" }))).toEqual({ ok: false, reason: "type" });
    expect(parseNotice(new FormData())).toEqual({ ok: false, reason: "type" });
    expect(parseNotice(form({ ...valid, title: " " }))).toEqual({ ok: false, reason: "title" });
    expect(parseNotice(form({ ...valid, body: "x".repeat(3001) }))).toEqual({ ok: false, reason: "body" });
    expect(parseNotice(form({ ...valid, instructions: "x".repeat(501) }))).toEqual({ ok: false, reason: "body" });
    expect(parseNotice(form({ ...valid, instructionsEn: "x".repeat(501) }))).toEqual({ ok: false, reason: "body" });
    expect(parseNotice(form({ ...valid, titleEn: "x".repeat(101) }))).toEqual({ ok: false, reason: "title" });
    expect(parseNotice(form({ ...valid, bodyEn: "x".repeat(3001) }))).toEqual({ ok: false, reason: "body" });
    expect(parseNotice(form({ ...valid, periodStart: "later" }))).toEqual({ ok: false, reason: "period" });
  });

  it("reads and refuses a correction", () => {
    expect(parseCorrection(form({ title: "Toiture", body: "Reporté", instructions: "Merci" }))).toEqual({
      ok: true,
      body: { title: "Toiture", body: "Reporté", instructions: "Merci" },
    });
    expect(parseCorrection(form({ title: "", body: "a" }))).toEqual({ ok: false, reason: "title" });
    expect(parseCorrection(form({ title: "a", body: "" }))).toEqual({ ok: false, reason: "body" });
    expect(parseCorrection(form({ title: "a", body: "b", instructions: "x".repeat(501) }))).toEqual({
      ok: false,
      reason: "body",
    });
  });

  it("names what went wrong", () => {
    expect(noticeProblem({ status: "done" })).toBeUndefined();
    expect(noticeProblem({ status: "invalid", reason: "period" })).toBe("period");
    expect(noticeProblem({ status: "refused", message: undefined })).toBe("refused");
  });

  it("fetches building notices and preserves read failures for the caller", async () => {
    const { fetchBuildingNotices } = await import("@/features/notices/server/notices.service");
    const fetcher = answer(200, { items: [notice] });
    vi.stubGlobal("fetch", fetcher);
    expect(await fetchBuildingNotices(BUILDING, "fr-CA")).toHaveLength(1);
    expect(String(fetcher.mock.calls[0]?.[0])).toContain(`/pages/buildings/${BUILDING}/notices`);
    vi.stubGlobal("fetch", answer(500, {}));
    await expect(fetchBuildingNotices(BUILDING, "fr-CA")).rejects.toThrow();
  });

  it("opens the notices the tenant had not yet read, and ignores a failure of that", async () => {
    const { fetchTenantNotices } = await import("@/features/notices/server/notices.service");
    const fetcher = vi.fn(async (url: unknown) =>
      String(url).endsWith("/my-building-notices")
        ? new Response(JSON.stringify({ items: [tenantNotice(false), tenantNotice(true)] }))
        : new Response("{}", { status: 500 }),
    );
    vi.stubGlobal("fetch", fetcher);
    expect(await fetchTenantNotices("fr-CA")).toHaveLength(2);
    expect(fetcher.mock.calls.map((call) => String(call[0]).replace("http://bff.test", ""))).toEqual([
      "/pages/my-building-notices",
      `/pages/my-building-notices/${NOTICE}`,
    ]);
    vi.stubGlobal("fetch", answer(500, {}));
    await expect(fetchTenantNotices("fr-CA")).rejects.toThrow();
  });

  it("marks a notice opened when the core answers", async () => {
    const { fetchTenantNotices } = await import("@/features/notices/server/notices.service");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) =>
        String(url).endsWith("/my-building-notices")
          ? new Response(JSON.stringify({ items: [tenantNotice(false)] }))
          : new Response(JSON.stringify(tenantNotice(true))),
      ),
    );
    expect(await fetchTenantNotices("fr-CA")).toHaveLength(1);
  });

  it("publishes, corrects, cancels and pins on the right routes", async () => {
    const service = await import("@/features/notices/server/notices.service");
    const fetcher = answer(200, {});
    vi.stubGlobal("fetch", fetcher);
    const urls = () => fetcher.mock.calls.map((call) => String(call[0]).replace("http://bff.test", ""));
    expect(await service.publishNotice(BUILDING, form(valid), "fr-CA", [UNIT])).toEqual({ status: "done" });
    await service.correctNotice(NOTICE, form({ title: "a", body: "b" }), "fr-CA");
    await service.cancelNotice(NOTICE, "fr-CA");
    await service.pinNotice(NOTICE, true, "fr-CA");
    expect(urls()).toEqual([
      `/actions/publish-building-notice/${BUILDING}`,
      `/actions/update-building-notice/${NOTICE}`,
      `/actions/cancel-building-notice/${NOTICE}`,
      `/actions/pin-building-notice/${NOTICE}`,
    ]);
    const init = fetcher.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(JSON.parse(String(init?.body)).unitIds).toEqual([UNIT]);
  });

  it("refuses what is invalid before calling the core, and passes the core's refusal on", async () => {
    const service = await import("@/features/notices/server/notices.service");
    const fetcher = answer(422, { title: "Refusé", detail: "Trop tard" });
    vi.stubGlobal("fetch", fetcher);
    expect(await service.publishNotice("nope", form(valid), "fr-CA", [])).toEqual({ status: "invalid", reason: "id" });
    expect(await service.publishNotice(BUILDING, form(valid), "fr-CA", ["nope"])).toEqual({
      status: "invalid",
      reason: "id",
    });
    expect(await service.publishNotice(BUILDING, form({ ...valid, title: "" }), "fr-CA", [])).toEqual({
      status: "invalid",
      reason: "title",
    });
    expect(await service.correctNotice("nope", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.correctNotice(NOTICE, form({ title: "" }), "fr-CA")).toEqual({
      status: "invalid",
      reason: "title",
    });
    expect(await service.cancelNotice("nope", "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.pinNotice("nope", true, "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(fetcher).not.toHaveBeenCalled();
    expect((await service.cancelNotice(NOTICE, "fr-CA")).status).toBe("refused");
  });

  it("refreshes the building page only when it worked", async () => {
    const actions = await import("@/features/notices/server/notices.actions");
    vi.stubGlobal("fetch", answer(200, {}));
    await actions.publishNoticeAction(BUILDING, [], form(valid));
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/buildings/[id]", "page");
    await actions.correctNoticeAction(NOTICE, form({ title: "a", body: "b" }));
    await actions.cancelNoticeAction(NOTICE);
    await actions.pinNoticeAction(NOTICE, false);
    expect(revalidatePath).toHaveBeenCalledTimes(4);
    revalidatePath.mockClear();
    await actions.publishNoticeAction(BUILDING, [], form({ ...valid, title: "" }));
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("a building notice that mentions a forbidden action (FR-ARR-06)", () => {
  it("is refused with the explanation instead of the generic words", async () => {
    vi.unstubAllGlobals();
    const service = await import("@/features/notices/server/notices.service");
    vi.stubGlobal("fetch", answer(422, { code: "text.self_help_blocked", detail: "Action interdite" }));
    const outcome = await service.publishNotice(BUILDING, form(valid), "fr-CA", [UNIT]);
    expect(outcome).toEqual({ status: "refused", message: "Action interdite", selfHelp: true });
    expect(noticeProblem(outcome)).toBe("selfHelp");
  });
});
