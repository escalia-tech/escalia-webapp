import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type CalculatorUnit,
  parseCalculatorForm,
  rentCalculationResultSchema,
  shownLines,
} from "@/features/leases/schemas/rent-calculator.schema";

vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => "ESCALIA_SESSION=abc", get: () => undefined }),
}));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));

const BUILDING = "00000000-0000-0000-0000-000000000001";
const UNITS: CalculatorUnit[] = [
  { unitId: "00000000-0000-0000-0000-000000000101", label: "101", leased: true, rentCents: 100_000 },
  { unitId: "00000000-0000-0000-0000-000000000102", label: "102", leased: false, rentCents: null },
];

function form(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) data.set(name, value);
  return data;
}

const BASE = {
  targetNoticeSendDate: "2026-02-01",
  "municipalTax.previous": "10000",
  "municipalTax.current": "10510",
  "unit.00000000-0000-0000-0000-000000000101.occupancy": "RENTED",
  "unit.00000000-0000-0000-0000-000000000101.rent": "1000,00",
  "unit.00000000-0000-0000-0000-000000000102.occupancy": "VACANT",
};

describe("FR-REN-02: rent calculator form", () => {
  it("sends dollars as cents and keeps an empty expense as not entered", () => {
    const parsed = parseCalculatorForm(form(BASE), BUILDING, UNITS, 1);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.body.municipalTax).toEqual({ previousCents: 1_000_000, currentCents: 1_051_000 });
    expect(parsed.body.schoolTax).toEqual({});
    expect(parsed.body.units[0]).toMatchObject({ occupancy: "RENTED", monthlyRentCents: 100_000, work: [] });
    expect(parsed.body.units[1]).toMatchObject({ occupancy: "VACANT", monthlyRentCents: 0 });
    expect(parsed.body.buildingWork).toEqual([]);
    expect(parsed.body.nonResidentialMonthlyRevenueCents).toBe(0);
  });

  it("reads building work, a unit's work, services and a proposed date", () => {
    const parsed = parseCalculatorForm(
      form({
        ...BASE,
        "schoolTax.current": "0",
        "buildingWork.0.description": "Toit",
        "buildingWork.0.gross": "30000",
        "buildingWork.0.subsidies": "10000",
        "buildingWork.0.loan": "1400",
        "unit.00000000-0000-0000-0000-000000000101.work": "4800",
        "unit.00000000-0000-0000-0000-000000000101.services": "50",
        "unit.00000000-0000-0000-0000-000000000101.rentChanged": "on",
        "unit.00000000-0000-0000-0000-000000000101.proposedEffectiveDate": "2026-07-01",
      }),
      BUILDING,
      UNITS,
      2,
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.body.schoolTax).toEqual({ currentCents: 0 });
    expect(parsed.body.buildingWork).toEqual([
      { description: "Toit", grossCostCents: 3_000_000, subsidiesCents: 1_000_000, annualLoanPaymentCents: 140_000 },
    ]);
    expect(parsed.body.units[0]).toMatchObject({
      personalServicesMonthlyCents: 5_000,
      rentChangedInLast12Months: true,
      proposedEffectiveDate: "2026-07-01",
      work: [{ description: "Travaux", grossCostCents: 480_000, subsidiesCents: 0 }],
    });
  });

  it("names the field to fix", () => {
    expect(parseCalculatorForm(form({ ...BASE, targetNoticeSendDate: "" }), BUILDING, UNITS, 1)).toEqual({
      ok: false,
      reason: "date",
      field: "targetNoticeSendDate",
    });
    expect(parseCalculatorForm(form({ ...BASE, "insurance.current": "abc" }), BUILDING, UNITS, 1)).toMatchObject({
      reason: "amount",
      field: "insurance.current",
    });
    expect(
      parseCalculatorForm(form({ ...BASE, "unit.00000000-0000-0000-0000-000000000101.rent": "" }), BUILDING, UNITS, 1),
    ).toMatchObject({ reason: "rent" });
    expect(parseCalculatorForm(form({ ...BASE, "buildingWork.0.gross": "100" }), BUILDING, UNITS, 1)).toMatchObject({
      reason: "work",
      field: "buildingWork.0.description",
    });
    expect(
      parseCalculatorForm(
        form({ ...BASE, "unit.00000000-0000-0000-0000-000000000101.occupancy": "VACANT" }),
        BUILDING,
        UNITS,
        1,
      ),
    ).toMatchObject({ reason: "noRented" });
    expect(
      parseCalculatorForm(
        form({ ...BASE, "unit.00000000-0000-0000-0000-000000000101.proposedEffectiveDate": "07/01/2026" }),
        BUILDING,
        UNITS,
        1,
      ),
    ).toMatchObject({ reason: "date" });
  });

  it("treats an unknown occupancy as vacant, and a work item needs its cost too", () => {
    const parsed = parseCalculatorForm(
      form({
        ...BASE,
        "unit.00000000-0000-0000-0000-000000000102.occupancy": "?",
        "buildingWork.0.description": "Balcons",
        "buildingWork.0.gross": "2000",
      }),
      BUILDING,
      UNITS,
      1,
    );
    expect(parsed.ok && parsed.body.units[1]?.occupancy).toBe("VACANT");
    expect(parsed.ok && parsed.body.buildingWork).toEqual([
      { description: "Balcons", grossCostCents: 200_000, subsidiesCents: 0 },
    ]);
    expect(
      parseCalculatorForm(form({ ...BASE, "buildingWork.0.description": "Toit" }), BUILDING, UNITS, 1),
    ).toMatchObject({ reason: "work" });
    const broken = {
      get: () => {
        throw new TypeError("broken");
      },
    } as unknown as FormData;
    expect(() => parseCalculatorForm(broken, BUILDING, UNITS, 1)).toThrow(TypeError);
  });

  it("shows the core's lines rounded to the cent, base always, zero lines left out", () => {
    const result = rentCalculationResultSchema.parse({
      method: "TAL_2026",
      cycle: "2026-2027",
      packVersion: "2026.1",
      available: true,
      missingCurrent: [],
      indicative: true,
      units: [
        {
          unitId: UNITS[0]?.unitId,
          occupancy: "RENTED",
          share: "0.5",
          proposal: {
            lines: { BASE: "31", MUNICIPAL_TAX: "0", BUILDING_CAPEX: "0.4166666666666666666666666666666667" },
            monthlyIncreaseCents: 3_142,
            newRentCents: 103_142,
            effectiveIncreasePercentage: "3.14",
            suggestedWholeDollarRent: 1_031,
            servicesPartIncrease: "0",
            missingPriorYearBaseline: [],
            warnings: [],
          },
        },
      ],
    });
    const proposal = result.units[0]?.proposal;
    expect(proposal).toBeDefined();
    if (!proposal) return;
    expect(shownLines(proposal)).toEqual([
      { line: "BASE", cents: 3_100 },
      { line: "BUILDING_CAPEX", cents: 42 },
    ]);
  });
});

const RESULT = {
  method: "TAL_2026",
  cycle: "2026-2027",
  packVersion: "2026.1",
  available: true,
  missingCurrent: [],
  indicative: true,
  units: [],
};
const CALCULATION = "00000000-0000-0000-0000-000000000301";
const SAVED = {
  id: CALCULATION,
  buildingId: BUILDING,
  createdAt: "2026-02-01T15:00:00Z",
  sharedWithTenant: false,
  result: RESULT,
};

describe("FR-REN-02: rent calculator actions", () => {
  const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
  beforeEach(() => vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test"));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("computes, saves and shares through the BFF", async () => {
    const actions = await import("@/features/leases/server/rent-calculator.actions");
    const fetcher = answer(200, RESULT);
    vi.stubGlobal("fetch", fetcher);
    expect(await actions.computeRentIncreaseAction(BUILDING, UNITS, 1, form(BASE))).toEqual({
      status: "computed",
      result: RESULT,
    });
    expect(String((fetcher.mock.calls.at(-1) as unknown[])[0])).toContain("/actions/compute-rent-increase");
    const saver = answer(201, SAVED);
    vi.stubGlobal("fetch", saver);
    expect(await actions.saveRentCalculationAction(BUILDING, UNITS, 1, form(BASE))).toMatchObject({
      status: "saved",
      saved: { id: CALCULATION },
    });
    const sent = JSON.parse(String(((saver.mock.calls.at(-1) as unknown[])[1] as RequestInit).body));
    expect(sent.documentIds).toEqual([]);
    expect(sent.input.buildingId).toBe(BUILDING);
    vi.stubGlobal("fetch", answer(200, { ...SAVED, sharedWithTenant: true }));
    expect(await actions.shareRentCalculationAction(CALCULATION)).toMatchObject({
      status: "saved",
      saved: { sharedWithTenant: true },
    });
  });

  it("returns the core's refusal, or a generic one when the answer is not understood", async () => {
    const actions = await import("@/features/leases/server/rent-calculator.actions");
    const detail = "Les paramètres du TAL pour 2027-2028 ne sont pas encore disponibles.";
    vi.stubGlobal("fetch", answer(422, { code: "renewals.rent.rate_cycle_not_published", detail }));
    expect(await actions.computeRentIncreaseAction(BUILDING, UNITS, 1, form(BASE))).toEqual({
      status: "refused",
      message: detail,
    });
    expect((await actions.saveRentCalculationAction(BUILDING, UNITS, 1, form(BASE))).status).toBe("refused");
    expect((await actions.shareRentCalculationAction(CALCULATION)).status).toBe("refused");
    vi.stubGlobal("fetch", answer(200, { unexpected: true }));
    const unknown = { status: "refused", message: undefined };
    expect(await actions.computeRentIncreaseAction(BUILDING, UNITS, 1, form(BASE))).toEqual(unknown);
    expect(await actions.saveRentCalculationAction(BUILDING, UNITS, 1, form(BASE))).toEqual(unknown);
    expect(await actions.shareRentCalculationAction(CALCULATION)).toEqual(unknown);
  });

  it("refuses a bad id or form without calling the BFF", async () => {
    const actions = await import("@/features/leases/server/rent-calculator.actions");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect((await actions.computeRentIncreaseAction("nope", UNITS, 1, form(BASE))).status).toBe("invalid");
    expect((await actions.saveRentCalculationAction("nope", UNITS, 1, form(BASE))).status).toBe("invalid");
    expect((await actions.shareRentCalculationAction("nope")).status).toBe("invalid");
    const bad = form({ ...BASE, targetNoticeSendDate: "" });
    expect(await actions.computeRentIncreaseAction(BUILDING, UNITS, 1, bad)).toMatchObject({ reason: "date" });
    expect(await actions.saveRentCalculationAction(BUILDING, UNITS, 1, bad)).toMatchObject({ reason: "date" });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
