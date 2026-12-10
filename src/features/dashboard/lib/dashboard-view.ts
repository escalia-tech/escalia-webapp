import type { MonthlyAmount } from "@/components/charts/monthly-amount";

import type { DashboardPage } from "../schemas/dashboard.schema";

/**
 * What the dashboard shows of the organization. A figure the source could not give is `null` and is shown as
 * unavailable, never as zero.
 */
export interface DashboardView {
  /** Reference month of the monetary figures (YYYY-MM). */
  period: string;
  kpis: {
    buildingCount: number | null;
    unitCount: number | null;
    rentDueCents: number | null;
    rentReceivedCents: number | null;
    receivedMissingCount: number;
  };
  monthly: MonthlyAmount[];
  unitsByBuilding: { id: string; name: string; unitCount: number }[];
  /** The figures of FR-DASH-01. */
  real: RealFigures;
  /** The setup checklist of a new landlord (FR-PORT-05). */
  setup: DashboardPage["setup"] | null;
}

export interface RealFigures {
  occupancy: { occupied: number; total: number; ratePercent: number | null } | null;
  /** Payments received over rent charged in the latest month, in percent; null when nothing was charged. */
  collectionPercent: number | null;
  arrears: { ageing: DashboardPage["ageing"]; receivableCents: number; creditCents: number; ledgersMissing: boolean };
  endingSoon: DashboardPage["endingSoon"];
  waiting: DashboardPage["waiting"];
  vacantUnits: DashboardPage["vacantUnits"];
  rent: DashboardPage["rent"];
}

/** Rent due and received are the figures of the latest month the BFF gave; without ledgers they stay unavailable. */
export function fromBff(page: DashboardPage, currentMonth: string): DashboardView {
  const latest = page.monthly.at(-1);
  return {
    period: latest?.month ?? currentMonth,
    kpis: {
      buildingCount: page.buildingCount ?? null,
      unitCount: page.unitCount ?? null,
      rentDueCents: latest?.dueCents ?? null,
      rentReceivedCents: latest?.receivedCents ?? null,
      receivedMissingCount: 0,
    },
    monthly: page.monthly,
    unitsByBuilding: page.unitsByBuilding,
    real: {
      occupancy: occupancy(page),
      collectionPercent:
        latest && latest.dueCents > 0 ? Math.round((latest.receivedCents / latest.dueCents) * 100) : null,
      arrears: {
        ageing: page.ageing,
        receivableCents: page.receivableCents,
        creditCents: page.creditCents,
        ledgersMissing: page.unavailable.includes("ledgers"),
      },
      endingSoon: page.endingSoon ?? null,
      waiting: page.waiting ?? null,
      vacantUnits: page.vacantUnits,
      rent: page.rent ?? null,
    },
    setup: page.setup ?? null,
  };
}

function occupancy(page: DashboardPage): RealFigures["occupancy"] {
  if (page.occupiedUnitCount == null || page.unitCount == null) return null;
  const total = page.unitCount;
  return {
    occupied: page.occupiedUnitCount,
    total,
    ratePercent: total > 0 ? Math.round((page.occupiedUnitCount / total) * 100) : null,
  };
}
