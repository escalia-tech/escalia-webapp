import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  comingPayments,
  parseRentChange,
  type RentSchedule,
  rentChangeProblem,
  rentChangeRefusal,
  rentScheduleSchema,
} from "@/features/leases/schemas/schedule.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));

const ID = "0197a000-0000-7000-8000-000000000001";
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

const line = (dueOn: string, state: "PLANNED" | "POSTED" | "CANCELLED", extra: object = {}) => ({
  id: `line-${dueOn}`,
  type: "RENT" as const,
  periodStart: dueOn,
  periodEnd: dueOn,
  dueOn,
  amountCents: 155_000,
  state,
  ...extra,
});

const schedule: RentSchedule = {
  leaseId: ID,
  items: [
    line("2027-04-15", "POSTED", { entryId: "entry-1", proration: { rentCents: 155_000, days: 16, daysInMonth: 30 } }),
    line("2027-05-01", "PLANNED"),
    line("2027-06-01", "CANCELLED"),
    line("2027-07-01", "PLANNED"),
    line("2027-08-01", "PLANNED"),
    line("2027-09-01", "PLANNED"),
  ],
};

describe("the rent schedule (FR-LEDG-02 section 7)", () => {
  it("reads the core's lines, with or without a proration", () => {
    const parsed = rentScheduleSchema.parse(schedule);
    expect(parsed.items[0]?.proration?.days).toBe(16);
    expect(parsed.items[1]?.proration).toBeUndefined();
    expect(rentScheduleSchema.safeParse({ leaseId: ID, items: [line("2027-05-01", "LATE" as never)] }).success).toBe(
      false,
    );
  });

  it("the tenant's next payments are the planned lines, soonest first", () => {
    expect(comingPayments(schedule, 3).map((one) => one.dueOn)).toEqual(["2027-05-01", "2027-07-01", "2027-08-01"]);
    expect(comingPayments({ leaseId: ID, items: [] }, 3)).toEqual([]);
  });
});

describe("fetchLeaseSchedule and fetchTenantSchedule", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("read the BFF pages of the lease", async () => {
    const { fetchLeaseSchedule, fetchTenantSchedule } = await import("@/features/leases/server/schedule.service");
    const fetcher = answer(200, schedule);
    vi.stubGlobal("fetch", fetcher);
    expect((await fetchLeaseSchedule(ID, "fr-CA"))?.items).toHaveLength(6);
    expect((await fetchTenantSchedule(ID, "fr-CA"))?.leaseId).toBe(ID);
    const urls = fetcher.mock.calls.map((call) => String((call as unknown[])[0]));
    expect(urls[0]).toContain(`/pages/leases/${ID}/schedule`);
    expect(urls[1]).toContain(`/pages/tenant/leases/${ID}/schedule`);
  });

  it("give null when the schedule cannot be read, so the rest of the page still shows", async () => {
    const { fetchLeaseSchedule, fetchTenantSchedule } = await import("@/features/leases/server/schedule.service");
    vi.stubGlobal("fetch", answer(404, { code: "ledger.lease_not_found" }));
    expect(await fetchLeaseSchedule(ID, "fr-CA")).toBeNull();
    expect(await fetchTenantSchedule(ID, "fr-CA")).toBeNull();
  });
});

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
const CHANGE = { effectiveFrom: "2027-07-01", rent: "1600,00", source: "TAL_DECISION" };

describe("a rent change (FR-LEDG-02 BR-9, section 6)", () => {
  it("reads the landlord's form", () => {
    expect(parseRentChange(form(CHANGE))).toEqual({
      ok: true,
      body: { effectiveFrom: "2027-07-01", rentCents: 160_000, source: "TAL_DECISION" },
    });
    expect(parseRentChange(form({ ...CHANGE, effectiveFrom: "juillet" }))).toEqual({
      ok: false,
      reason: "date",
      field: "effectiveFrom",
    });
    expect(parseRentChange(form({ ...CHANGE, rent: "0" }))).toEqual({ ok: false, reason: "amount", field: "rent" });
    expect(parseRentChange(form({ ...CHANGE, rent: "1000001" }))).toEqual({
      ok: false,
      reason: "amount",
      field: "rent",
    });
    expect(parseRentChange(form({ ...CHANGE, source: "RENEWAL" }))).toEqual({
      ok: false,
      reason: "source",
      field: "source",
    });
    expect(parseRentChange(new FormData())).toEqual({ ok: false, reason: "date", field: "effectiveFrom" });
  });

  it("names each refusal and each problem", () => {
    expect(rentChangeRefusal("ledger.rent_change.same")).toBe("same");
    expect(rentChangeRefusal("ledger.other")).toBeUndefined();
    expect(rentChangeRefusal(undefined)).toBeUndefined();
    expect(rentChangeProblem({ status: "invalid", reason: "key" })).toBe("invalid.reload");
    expect(rentChangeProblem({ status: "invalid", reason: "id" })).toBe("invalid.reload");
    expect(rentChangeProblem({ status: "invalid", reason: "amount", field: "rent" })).toBe("invalid.amount");
    expect(rentChangeProblem({ status: "refused", reason: "exists", message: undefined })).toBe("refused.exists");
    expect(rentChangeProblem({ status: "refused", reason: undefined, message: "x" })).toBe("refused.other");
    expect(rentChangeProblem({ status: "unknown" })).toBe("refused.other");
    expect(rentChangeProblem({ status: "done" })).toBeUndefined();
  });
});

describe("previewRentChange and recordRentChange", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("preview, then record under the key", async () => {
    const { previewRentChange, recordRentChange } = await import("@/features/leases/server/schedule.service");
    const preview = { effectiveFrom: "2027-07-01", fromCents: 155_000, toCents: 160_000, lines: 9 };
    const fetcher = answer(200, preview);
    vi.stubGlobal("fetch", fetcher);
    expect(await previewRentChange(ID, form(CHANGE), "fr-CA")).toEqual({ status: "preview", preview });
    vi.stubGlobal("fetch", answer(200, schedule));
    expect(await recordRentChange(ID, "key-0001-rent", form(CHANGE), "fr-CA")).toEqual({ status: "done" });
    const call = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(call[0])).toContain(`/actions/preview-rent-change/${ID}`);
    expect(JSON.parse(String(call[1].body))).toEqual({
      effectiveFrom: "2027-07-01",
      rentCents: 160_000,
      source: "TAL_DECISION",
    });
  });

  it("refuses what it cannot send and relays what the core refuses", async () => {
    const { previewRentChange, recordRentChange } = await import("@/features/leases/server/schedule.service");
    vi.stubGlobal("fetch", answer(422, { code: "ledger.rent_change.not_period_start", detail: "Le nouveau loyer…" }));
    expect(await previewRentChange("nope", form(CHANGE), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await previewRentChange(ID, form({ ...CHANGE, rent: "" }), "fr-CA")).toEqual({
      status: "invalid",
      reason: "amount",
      field: "rent",
    });
    expect(await recordRentChange("nope", "key-0001-rent", form(CHANGE), "fr-CA")).toEqual({
      status: "invalid",
      reason: "id",
    });
    expect(await recordRentChange(ID, "short", form(CHANGE), "fr-CA")).toEqual({ status: "invalid", reason: "key" });
    expect(await recordRentChange(ID, "key-0001-rent", form({ ...CHANGE, source: "" }), "fr-CA")).toEqual({
      status: "invalid",
      reason: "source",
      field: "source",
    });
    expect(await previewRentChange(ID, form(CHANGE), "fr-CA")).toMatchObject({
      status: "refused",
      reason: "notPeriodStart",
    });
    expect(await recordRentChange(ID, "key-0001-rent", form(CHANGE), "fr-CA")).toMatchObject({
      status: "refused",
      reason: "notPeriodStart",
    });
    vi.stubGlobal("fetch", answer(200, { lines: "nine" }));
    expect(await previewRentChange(ID, form(CHANGE), "fr-CA")).toEqual({ status: "unknown" });
  });
});
