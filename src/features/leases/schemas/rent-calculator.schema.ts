import { z } from "zod";

import { dollarsToCents, dollarsToCentsOrZero } from "./leases.schema";

/** The lines of FR-REN-02, in the order the TAL form shows them. */
export const RENT_LINES = [
  "BASE",
  "MUNICIPAL_TAX",
  "SCHOOL_TAX",
  "INSURANCE",
  "BUILDING_CAPEX",
  "UNIT_CAPEX",
  "NEW_SERVICE",
] as const;
export type RentLine = (typeof RENT_LINES)[number];

export const EXPENSES = ["municipalTax", "schoolTax", "insurance"] as const;
export type ExpenseKey = (typeof EXPENSES)[number];

const proposalSchema = z.object({
  lines: z.record(z.string(), z.string()),
  monthlyIncreaseCents: z.number().int(),
  newRentCents: z.number().int(),
  effectiveIncreasePercentage: z.string().nullish(),
  suggestedWholeDollarRent: z.number().int(),
  servicesPartIncrease: z.string(),
  missingPriorYearBaseline: z.array(z.string()),
  warnings: z.array(z.string()),
});
export type RentProposal = z.infer<typeof proposalSchema>;

const unitResultSchema = z.object({
  unitId: z.string(),
  occupancy: z.enum(["RENTED", "VACANT", "OWNER_OCCUPIED"]),
  share: z.string(),
  renewalEffectiveDate: z.string().nullish(),
  noticeStatus: z.string().nullish(),
  sectionFStatus: z.string().nullish(),
  proposal: proposalSchema.nullish(),
});
export type RentUnitResult = z.infer<typeof unitResultSchema>;

/** `RentCalculationResult` of the core: every figure is computed there (FR-REN-02 BR-4). */
export const rentCalculationResultSchema = z.object({
  method: z.string(),
  cycle: z.string(),
  packVersion: z.string(),
  available: z.boolean(),
  error: z.string().nullish(),
  missingCurrent: z.array(z.string()),
  units: z.array(unitResultSchema),
  indicative: z.boolean(),
});
export type RentCalculationResult = z.infer<typeof rentCalculationResultSchema>;

export const savedRentCalculationSchema = z.object({
  id: z.string(),
  buildingId: z.string(),
  createdAt: z.string(),
  sharedWithTenant: z.boolean(),
  sharedAt: z.string().nullish(),
  input: z.object({ targetNoticeSendDate: z.string() }).nullish(),
  result: rentCalculationResultSchema,
});
export type SavedRentCalculation = z.infer<typeof savedRentCalculationSchema>;

export interface CalculatorUnit {
  unitId: string;
  label: string;
  leased: boolean;
  rentCents: number | null;
  /** The lease in force on the unit, when it is leased: the notice of modification is for that lease. */
  leaseId?: string | null;
}

interface ExpenseBody {
  previousCents?: number;
  currentCents?: number;
}

interface CapExBody {
  description: string;
  grossCostCents: number;
  subsidiesCents: number;
  annualLoanPaymentCents?: number;
}

export interface RentCalculationBody {
  buildingId: string;
  targetNoticeSendDate: string;
  nonResidentialMonthlyRevenueCents: number;
  otherAnnualRevenueCents: number;
  municipalTax: ExpenseBody;
  schoolTax: ExpenseBody;
  insurance: ExpenseBody;
  buildingWork: CapExBody[];
  units: {
    unitId: string;
    occupancy: "RENTED" | "VACANT" | "OWNER_OCCUPIED";
    monthlyRentCents: number;
    personalServicesMonthlyCents: number;
    work: CapExBody[];
    newServiceAnnualCents: number;
    rentChangedInLast12Months: boolean;
    proposedEffectiveDate?: string;
  }[];
}

export type CalculatorProblem = "date" | "amount" | "rent" | "work" | "noRented";
export type CalculatorParse =
  | { ok: true; body: RentCalculationBody }
  | { ok: false; reason: CalculatorProblem; field: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const OCCUPANCIES = ["RENTED", "VACANT", "OWNER_OCCUPIED"] as const;

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

class Refused extends Error {
  constructor(
    readonly reason: CalculatorProblem,
    readonly field: string,
  ) {
    super(reason);
  }
}

/** An optional amount: empty is "not entered" (undefined), "0" is zero, anything else must be dollars. */
function optional(form: FormData, name: string): number | undefined {
  const raw = text(form, name);
  if (raw === "") return undefined;
  const cents = dollarsToCentsOrZero(raw);
  if (cents === undefined) throw new Refused("amount", name);
  return cents;
}

function zeroIfEmpty(form: FormData, name: string): number {
  return optional(form, name) ?? 0;
}

function work(form: FormData, prefix: string, rows: number): CapExBody[] {
  const items: CapExBody[] = [];
  for (let row = 0; row < rows; row += 1) {
    const name = `${prefix}.${row}`;
    const description = text(form, `${name}.description`);
    const gross = optional(form, `${name}.gross`);
    if (description === "" && gross === undefined) continue;
    if (description === "" || gross === undefined) throw new Refused("work", `${name}.description`);
    const loan = optional(form, `${name}.loan`);
    items.push({
      description,
      grossCostCents: gross,
      subsidiesCents: zeroIfEmpty(form, `${name}.subsidies`),
      ...(loan === undefined ? {} : { annualLoanPaymentCents: loan }),
    });
  }
  return items;
}

/**
 * The calculator form as the core's `RentCalculationInput`. Amounts are typed in dollars and sent in cents; an expense
 * left empty stays "not entered", so the core can say which current amount is missing (TC-02) or which prior-year
 * baseline is (BR-4e). Nothing is computed here.
 */
export function parseCalculatorForm(
  form: FormData,
  buildingId: string,
  units: CalculatorUnit[],
  workRows: number,
): CalculatorParse {
  try {
    const notice = text(form, "targetNoticeSendDate");
    if (!DAY.test(notice)) throw new Refused("date", "targetNoticeSendDate");
    const expense = (key: ExpenseKey): ExpenseBody => {
      const previous = optional(form, `${key}.previous`);
      const current = optional(form, `${key}.current`);
      return {
        ...(previous === undefined ? {} : { previousCents: previous }),
        ...(current === undefined ? {} : { currentCents: current }),
      };
    };
    const body: RentCalculationBody = {
      buildingId,
      targetNoticeSendDate: notice,
      nonResidentialMonthlyRevenueCents: zeroIfEmpty(form, "nonResidential"),
      otherAnnualRevenueCents: zeroIfEmpty(form, "otherRevenue"),
      municipalTax: expense("municipalTax"),
      schoolTax: expense("schoolTax"),
      insurance: expense("insurance"),
      buildingWork: work(form, "buildingWork", workRows),
      units: units.map((unit) => {
        const name = `unit.${unit.unitId}`;
        const occupancyText = text(form, `${name}.occupancy`);
        const occupancy = OCCUPANCIES.find((value) => value === occupancyText) ?? "VACANT";
        const rent = dollarsToCents(text(form, `${name}.rent`));
        if (rent === undefined && occupancy === "RENTED") throw new Refused("rent", `${name}.rent`);
        const proposed = text(form, `${name}.proposedEffectiveDate`);
        if (proposed !== "" && !DAY.test(proposed)) throw new Refused("date", `${name}.proposedEffectiveDate`);
        const unitWork = optional(form, `${name}.work`);
        return {
          unitId: unit.unitId,
          occupancy,
          monthlyRentCents: rent ?? 0,
          personalServicesMonthlyCents: zeroIfEmpty(form, `${name}.services`),
          work:
            unitWork === undefined || unitWork === 0
              ? []
              : [
                  {
                    description: text(form, `${name}.workDescription`) || "Travaux",
                    grossCostCents: unitWork,
                    subsidiesCents: zeroIfEmpty(form, `${name}.workSubsidies`),
                  },
                ],
          newServiceAnnualCents: zeroIfEmpty(form, `${name}.newService`),
          rentChangedInLast12Months: form.get(`${name}.rentChanged`) === "on",
          ...(proposed === "" ? {} : { proposedEffectiveDate: proposed }),
        };
      }),
    };
    if (!body.units.some((unit) => unit.occupancy === "RENTED")) throw new Refused("noRented", "units");
    return { ok: true, body };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, reason: error.reason, field: error.field };
    throw error;
  }
}

/** A decimal line of the core, rounded to the cent for display only (BR-4a: the totals are the core's). */
export function lineCents(amount: string): number {
  return Math.round(Number(amount) * 100);
}

/** The lines worth a row: those the core returned with an amount, in the TAL form's order; the base always shows. */
export function shownLines(proposal: RentProposal): { line: RentLine; cents: number }[] {
  return RENT_LINES.flatMap((line) => {
    const amount = proposal.lines[line];
    return amount === undefined ? [] : [{ line, cents: lineCents(amount) }];
  }).filter((row) => row.line === "BASE" || row.cents !== 0);
}

export type CalculatorOutcome =
  | { status: "computed"; result: RentCalculationResult }
  | { status: "saved"; saved: SavedRentCalculation }
  | { status: "invalid"; reason: CalculatorProblem; field: string }
  | { status: "refused"; message: string | undefined };
