import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { comingPayments, type RentSchedule, rentScheduleSchema } from "@/features/leases/schemas/schedule.schema";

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
