import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { monthCsv } from "@/features/payments/lib/month-csv";
import {
  buildingOverviewSchema,
  loyersPageSchema,
  monthTotal,
  parsePaymentsQuery,
} from "@/features/payments/schemas/payments.schema";

vi.mock("next/headers", () => ({ cookies: async () => ({ toString: () => "ESCALIA_SESSION=abc" }) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));

const ID = "0197a000-0000-7000-8000-000000000001";
const answer = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));

describe("the query of the payments page", () => {
  it("keeps what looks right and drops the rest", () => {
    expect(parsePaymentsQuery({})).toEqual({
      view: "balances",
      building: undefined,
      late: false,
      q: undefined,
      month: undefined,
    });
    expect(
      parsePaymentsQuery({ view: "month", building: ID, late: "true", q: "  12 ", month: ["2026-11", "x"] }),
    ).toEqual({ view: "month", building: ID, late: true, q: "12", month: "2026-11" });
    const dropped = parsePaymentsQuery({ view: "x", building: "nope", late: "yes", q: "  ", month: "2026-13" });
    expect(dropped).toEqual({ view: "balances", building: undefined, late: false, q: undefined, month: undefined });
    expect(parsePaymentsQuery({ q: "x".repeat(80) }).q).toHaveLength(40);
  });
});

describe("month totals", () => {
  const row = (vacant: boolean, chargedCents?: number | null) => ({
    buildingName: "Building",
    unitLabel: "1",
    vacant,
    chargedCents,
  });

  it("shows unavailable when an occupied unit is missing a value and ignores vacant units", () => {
    expect(monthTotal([row(false, 120_000), row(true, null)], "chargedCents")).toBe(120_000);
    expect(monthTotal([row(false, 120_000), row(false, null)], "chargedCents")).toBeNull();
    expect(monthTotal([row(true, null)], "chargedCents")).toBe(0);
  });
});

describe("the month view as a CSV", () => {
  const headers = ["Immeuble", "Logement", "Facturé", "Reçu", "Écart", "Dû le", "Payé le", "Jours de retard"] as const;

  it("has the rows of the screen and a total, with vacant units marked", () => {
    const csv = monthCsv(
      [
        {
          buildingName: "6-plex",
          unitLabel: "1",
          vacant: false,
          chargedCents: 100_000,
          receivedCents: 50_000,
          differenceCents: 50_000,
          settled: { dueOn: "2026-11-01", paidOn: "2026-11-06", lateDays: 5 },
        },
        { buildingName: "6-plex", unitLabel: "2", vacant: true },
        { buildingName: "6-plex", unitLabel: "3", vacant: false },
      ],
      headers,
      "Vacant",
    );
    expect(csv).toBe(
      "﻿Immeuble,Logement,Facturé,Reçu,Écart,Dû le,Payé le,Jours de retard\r\n6-plex,1,1000.00,500.00,500.00,2026-11-01,2026-11-06,5\r\n6-plex,2 (Vacant),,,,,,\r\n6-plex,3,,,,,,\r\n,,,,,,,\r\n",
    );
  });

  it("FR-LEDG-06 AC-8: has the same rows and totals as the screen, plus Dû le, Payé le and Jours de retard", () => {
    const rows = [
      {
        buildingName: "6-plex",
        unitLabel: "1",
        vacant: false,
        chargedCents: 100_000,
        receivedCents: 100_000,
        differenceCents: 0,
        settled: { dueOn: "2026-11-01", paidOn: "2026-11-06", lateDays: 5 },
      },
      {
        buildingName: "6-plex",
        unitLabel: "2",
        vacant: false,
        chargedCents: 120_000,
        receivedCents: 20_000,
        differenceCents: 100_000,
      },
      { buildingName: "6-plex", unitLabel: "3", vacant: true },
    ];
    const lines = monthCsv(rows, headers, "Vacant").replace("\uFEFF", "").trimEnd().split("\r\n");
    expect(lines[0]).toBe(headers.join(","));
    expect(lines.slice(1, -1).map((line) => line.split(",").slice(0, 2))).toEqual(
      rows.map((row) => [row.buildingName, row.vacant ? `${row.unitLabel} (Vacant)` : row.unitLabel]),
    );
    const total = lines.at(-1)?.split(",") ?? [];
    const screen = (["chargedCents", "receivedCents", "differenceCents"] as const).map((field) =>
      (Number(monthTotal(rows, field)) / 100).toFixed(2),
    );
    expect(total.slice(2, 5)).toEqual(screen);
    expect(lines[1]?.split(",").slice(5)).toEqual(["2026-11-01", "2026-11-06", "5"]);

    const unavailable = monthCsv(
      [...rows, { buildingName: "6-plex", unitLabel: "4", vacant: false }],
      headers,
      "Vacant",
    );
    expect(monthTotal([...rows, { buildingName: "6-plex", unitLabel: "4", vacant: false }], "chargedCents")).toBeNull();
    expect(unavailable.trimEnd().split("\r\n").at(-1)).toBe(",,,,,,,");
  });

  it("FR-LEDG-06 AC-12: exports the last payment date for a partial rent without claiming it was late", () => {
    const lines = monthCsv(
      [
        {
          buildingName: "6-plex",
          unitLabel: "1",
          vacant: false,
          chargedCents: 100_000,
          receivedCents: 50_000,
          differenceCents: 50_000,
          lastPaymentOn: "2026-11-06",
        },
      ],
      headers,
      "Vacant",
    )
      .replace("\uFEFF", "")
      .trimEnd()
      .split("\r\n");

    expect(lines[1]?.split(",").slice(5)).toEqual(["", "2026-11-06", ""]);
  });

  it("writes a cell that could run as a formula as text, and quotes what needs it", () => {
    const csv = monthCsv(
      [
        {
          buildingName: '=SUM(A1) "x", y',
          unitLabel: "1",
          vacant: false,
          chargedCents: 0,
          receivedCents: 0,
          differenceCents: 0,
          settled: null,
        },
      ],
      headers,
      "Vacant",
    );
    expect(csv).toContain(`"'=SUM(A1) ""x"", y",1,0.00,0.00,0.00,,,`);
  });
});

describe("payments server code", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reads the payments with the filters the person chose", async () => {
    const fetcher = answer({
      month: "2026-11",
      rows: [],
      totals: { owedCents: 0, creditCents: 0, lateLeases: 0, missingLeases: 0 },
      months: [],
      unavailable: [],
    });
    vi.stubGlobal("fetch", fetcher);
    const { fetchPayments } = await import("@/features/payments/server/payments.service");

    await fetchPayments({ view: "month", building: ID, late: true, q: "1", month: "2026-10" }, "fr-CA");
    await fetchPayments(
      { view: "balances", building: undefined, late: false, q: undefined, month: undefined },
      "fr-CA",
    );

    const first = (fetcher.mock.calls[0] as unknown as [URL])[0].toString();
    const second = (fetcher.mock.calls[1] as unknown as [URL])[0].toString();
    expect(first).toBe(`http://bff.test/pages/payments?building=${ID}&late=true&q=1&month=2026-10`);
    expect(second).toBe("http://bff.test/pages/payments");
  });

  it("reads the rent grid of a building, and refuses an id that is not a UUID before calling anything", async () => {
    const grid = { months: ["2026-11"], units: [{ unitId: ID, label: "1", cells: ["PAID"] }], unavailable: [] };
    const fetcher = answer(grid);
    vi.stubGlobal("fetch", fetcher);
    const { fetchLoyers } = await import("@/features/payments/server/payments.service");

    await expect(fetchLoyers(ID, "fr-CA")).resolves.toEqual(loyersPageSchema.parse(grid));
    expect(() => fetchLoyers("nope", "fr-CA")).toThrow("Building not found");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe("the building overview", () => {
  it("is fetched for one building, and an id that is not a UUID is refused before calling anything", async () => {
    const body = {
      month: "2026-11",
      rent: null,
      late: { units: 0, totalCents: 0, longestDays: 0 },
      creditCents: 0,
      occupation: { rented: 0, vacant: 1, endingWithinSixMonths: 0 },
      latest: [],
      unavailable: [],
    };
    const fetcher = answer(body);
    vi.stubGlobal("fetch", fetcher);
    const { fetchOverview } = await import("@/features/payments/server/payments.service");

    await expect(fetchOverview(ID, "fr-CA")).resolves.toEqual(buildingOverviewSchema.parse(body));
    expect(() => fetchOverview("nope", "fr-CA")).toThrow("Building not found");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("reads the cards of the BFF, with or without a rent card", () => {
    const base = {
      month: "2026-11",
      late: { units: 1, totalCents: 50_000, longestDays: 26 },
      creditCents: 0,
      occupation: { rented: 2, vacant: 0, endingWithinSixMonths: 0 },
      latest: [{ leaseId: ID, unitLabel: "1", tenants: ["Ana"], balanceCents: 50_000, daysLate: 26 }],
      unavailable: [],
    };
    const withRent = buildingOverviewSchema.parse({
      ...base,
      rent: { chargedCents: 100_000, receivedCents: 50_000, gapCents: 50_000 },
    });
    expect(withRent.rent?.gapCents).toBe(50_000);
    expect(buildingOverviewSchema.parse({ ...base, rent: null }).rent).toBeNull();
    expect(buildingOverviewSchema.safeParse({ ...base, unavailable: ["x"] }).success).toBe(false);
  });
});
