import { describe, expect, it } from "vitest";

import { fromBff } from "@/features/dashboard/lib/dashboard-view";
import { dashboardPageSchema } from "@/features/dashboard/schemas/dashboard.schema";

const ageing = { currentCents: 0, days1to7Cents: 0, days8to21Cents: 0, days22PlusCents: 0 };
const page = dashboardPageSchema.parse({
  buildingCount: 2,
  unitCount: 8,
  inForceLeaseCount: 5,
  unitsByBuilding: [{ id: "b1", name: "6-plex Villeray", unitCount: 6 }],
  monthly: [
    { month: "2026-10", dueCents: 100, receivedCents: 100 },
    { month: "2026-11", dueCents: 200, receivedCents: 150 },
  ],
  receivableCents: 50,
  creditCents: 0,
  ageing,
  occupiedUnitCount: 6,
  endingSoon: { within60: 1, within90: 2, next: [] },
  waiting: { outForSignature: 1, invitationsPending: 2, neverInvited: 3 },
  vacantUnits: [{ buildingName: "6-plex Villeray", unitLabel: "2", daysVacant: 40, lastRentCents: 90000 }],
  rent: { actualCents: 250000, vacancyCents: 90000, unitsWithoutKnownRent: 0 },
  unavailable: [],
});

describe("the setup checklist (FR-PORT-05)", () => {
  const setup = {
    steps: [
      { code: "PROFILE", state: "DONE" },
      { code: "BUILDING", state: "TODO" },
    ],
    done: 1,
    next: "BUILDING",
    dismissed: false,
    allDone: false,
  };

  it("is carried to the view when the BFF gives it, and absent otherwise", () => {
    const withSetup = dashboardPageSchema.parse({ ...page, setup });
    expect(fromBff(withSetup, "2026-11").setup?.next).toBe("BUILDING");
    expect(fromBff(page, "2026-11").setup).toBeNull();
    expect(fromBff({ ...page, setup: null }, "2026-11").setup).toBeNull();
  });

  it("refuses a step it does not know", () => {
    expect(
      dashboardPageSchema.safeParse({ ...page, setup: { ...setup, steps: [{ code: "X", state: "DONE" }] } }).success,
    ).toBe(false);
  });
});

describe("fromBff", () => {
  it("FR-DASH-01 AC-1: shows 4 of 6 occupied units as 67 percent", () => {
    const view = fromBff({ ...page, unitCount: 6, occupiedUnitCount: 4 }, "2026-11");

    expect(view.real?.occupancy).toEqual({ occupied: 4, total: 6, ratePercent: 67 });
  });

  it("FR-DASH-01 AC-2: calculates collection from the latest month's charged and received rent", () => {
    const view = fromBff(
      {
        ...page,
        monthly: [
          { month: "2026-10", dueCents: 200_000, receivedCents: 200_000 },
          { month: "2026-11", dueCents: 100_000, receivedCents: 60_000 },
        ],
      },
      "2026-11",
    );

    expect(view.kpis).toMatchObject({ rentDueCents: 100_000, rentReceivedCents: 60_000 });
    expect(view.real?.collectionPercent).toBe(60);
  });

  it("shows the latest month as the rent due and received from the BFF", () => {
    const view = fromBff(page, "2026-11");

    expect(view).toMatchObject({
      period: "2026-11",
      kpis: { buildingCount: 2, unitCount: 8, rentDueCents: 200, rentReceivedCents: 150 },
    });
  });

  it("FR-DASH-01 AC-8: keeps figures with an unavailable source null, never zero", () => {
    const view = fromBff({ ...page, buildingCount: null, unitCount: undefined, monthly: [] }, "2026-11");

    expect(view.period).toBe("2026-11");
    expect(view.kpis).toEqual({
      buildingCount: null,
      unitCount: null,
      rentDueCents: null,
      rentReceivedCents: null,
      receivedMissingCount: 0,
    });
  });
});

describe("fromBff, the added metrics", () => {
  it("computes the occupancy and collection rates and passes the rest through", () => {
    const real = fromBff(page, "2026-11").real;

    expect(real?.occupancy).toEqual({ occupied: 6, total: 8, ratePercent: 75 });
    expect(real?.collectionPercent).toBe(75);
    expect(real?.waiting).toEqual({ outForSignature: 1, invitationsPending: 2, neverInvited: 3 });
    expect(real?.rent?.actualCents).toBe(250000);
    expect(real?.vacantUnits).toHaveLength(1);
    expect(real?.arrears.ledgersMissing).toBe(false);
  });

  it("shows no rate when nothing was charged or there are no units, and no occupancy when a source is missing", () => {
    const empty = fromBff(
      { ...page, unitCount: 0, occupiedUnitCount: 0, monthly: [{ month: "2026-11", dueCents: 0, receivedCents: 0 }] },
      "2026-11",
    ).real;
    const missing = fromBff(
      {
        ...page,
        occupiedUnitCount: undefined,
        endingSoon: undefined,
        waiting: undefined,
        rent: undefined,
        monthly: [],
      },
      "2026-11",
    ).real;

    expect(empty?.occupancy).toEqual({ occupied: 0, total: 0, ratePercent: null });
    expect(empty?.collectionPercent).toBeNull();
    expect(missing).toMatchObject({
      occupancy: null,
      endingSoon: null,
      waiting: null,
      rent: null,
      collectionPercent: null,
    });
  });

  it("flags missing ledgers", () => {
    expect(fromBff({ ...page, unavailable: ["ledgers"] }, "2026-11").real?.arrears.ledgersMissing).toBe(true);
  });
});
