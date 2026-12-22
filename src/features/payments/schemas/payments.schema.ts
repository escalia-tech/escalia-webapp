import { z } from "zod";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A rent that is closed: the day it was due, the day the last payment landed and the days between. */
const SETTLED = z.object({ dueOn: z.string(), paidOn: z.string(), lateDays: z.number() });

const SOURCES = z.array(z.enum(["buildings", "leases", "ledgers"]));

/** `PaymentsPage` of escalia-bff `pages.yaml` (FR-LEDG-06): balances by lease, totals and one month by unit. */
export const paymentsPageSchema = z.object({
  month: z.string(),
  rows: z.array(
    z.object({
      leaseId: z.string(),
      buildingId: z.string(),
      buildingName: z.string(),
      unitLabel: z.string(),
      tenants: z.array(z.string()),
      balanceCents: z.number().nullable().optional(),
      creditCents: z.number().nullable().optional(),
      daysLate: z.number().nullable().optional(),
      lastPaymentOn: z.string().nullable().optional(),
      lastPaymentCents: z.number().nullable().optional(),
      lastPaidLateDays: z.number().nullable().optional(),
    }),
  ),
  totals: z.object({
    owedCents: z.number(),
    creditCents: z.number(),
    lateLeases: z.number(),
    missingLeases: z.number(),
  }),
  months: z.array(
    z.object({
      buildingName: z.string(),
      unitLabel: z.string(),
      vacant: z.boolean(),
      chargedCents: z.number().nullable().optional(),
      receivedCents: z.number().nullable().optional(),
      differenceCents: z.number().nullable().optional(),
      settled: SETTLED.nullable().optional(),
      lastPaymentOn: z.string().nullable().optional(),
    }),
  ),
  unavailable: SOURCES,
});
export type PaymentsPage = z.infer<typeof paymentsPageSchema>;

/** A month total is unknown if any occupied unit is missing that value; vacant units are not rent rows. */
export function monthTotal<K extends "chargedCents" | "receivedCents" | "differenceCents">(
  rows: PaymentsPage["months"],
  field: K,
): number | null {
  const occupied = rows.filter((row) => !row.vacant);
  const values = occupied.map((row) => row[field]);
  if (values.some((value) => value == null)) return null;
  return values.reduce((total, value) => total + (value ?? 0), 0);
}

export const CELL_STATUSES = ["PAID", "PAID_LATE", "PARTIAL", "UNPAID", "NO_LEASE", "UNAVAILABLE"] as const;
export type CellStatus = (typeof CELL_STATUSES)[number];

/** `LoyersPage` of escalia-bff `pages.yaml`: units by the last twelve months, one status per cell. */
export const loyersPageSchema = z.object({
  months: z.array(z.string()),
  units: z.array(
    z.object({
      unitId: z.string(),
      label: z.string(),
      cells: z.array(z.enum(CELL_STATUSES)),
      late: z.array(SETTLED.nullable()).optional(),
    }),
  ),
  unavailable: SOURCES,
});
export type LoyersPage = z.infer<typeof loyersPageSchema>;

/** `BuildingOverviewPage` of escalia-bff `pages.yaml`: the finance cards of one building for a month. */
export const buildingOverviewSchema = z.object({
  month: z.string(),
  rent: z.object({ chargedCents: z.number(), receivedCents: z.number(), gapCents: z.number() }).nullable().optional(),
  late: z.object({ units: z.number(), totalCents: z.number(), longestDays: z.number() }),
  creditCents: z.number(),
  occupation: z.object({ rented: z.number(), vacant: z.number(), endingWithinSixMonths: z.number() }),
  latest: z.array(
    z.object({
      leaseId: z.string(),
      unitLabel: z.string(),
      tenants: z.array(z.string()),
      balanceCents: z.number(),
      daysLate: z.number(),
    }),
  ),
  unavailable: SOURCES,
});
export type BuildingOverview = z.infer<typeof buildingOverviewSchema>;

export type PaymentsView = "balances" | "month";
export interface PaymentsQuery {
  view: PaymentsView;
  building: string | undefined;
  late: boolean;
  q: string | undefined;
  month: string | undefined;
}

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** The query of the page, from the address: anything that does not look right is dropped. */
export function parsePaymentsQuery(raw: Record<string, string | string[] | undefined>): PaymentsQuery {
  const building = one(raw.building);
  const month = one(raw.month);
  const q = one(raw.q)?.trim();
  return {
    view: one(raw.view) === "month" ? "month" : "balances",
    building: building && ID.test(building) ? building : undefined,
    late: one(raw.late) === "true",
    q: q ? q.slice(0, 40) : undefined,
    month: month && MONTH.test(month) ? month : undefined,
  };
}
