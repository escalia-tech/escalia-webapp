import { getLocale, getTranslations } from "next-intl/server";

import { SectionError } from "@/components/feedback/section-error";
import { fetchBuilding, fetchUnitFinances } from "@/features/portfolio/server/portfolio.service";
import { settle } from "@/server/bff-pages/sections";

import { quebecToday } from "../schemas/renewals";
import type { CalculatorUnit } from "../schemas/rent-calculator.schema";
import { RentCalculatorForm } from "./rent-calculator-form";

/**
 * FR-REN-02 on the building's "Loyers" tab (no menu of its own): the TAL 2026 rent increase calculator, folded until the
 * landlord opens it. Leased units come prefilled with their rent; every figure is the core's.
 */
export async function RentCalculatorSection({ buildingId }: { buildingId: string }) {
  const [t, locale] = await Promise.all([getTranslations("payments.rentCalculator"), getLocale()]);
  const [building, finances] = await Promise.all([
    settle(fetchBuilding(buildingId, locale)),
    settle(fetchUnitFinances(buildingId, locale)),
  ]);
  if (!building.ok || !finances.ok || !finances.value.leasesAvailable) {
    return <SectionError title={t("unitDataUnavailable")} />;
  }
  const leased = new Map(finances.value.items.map((item) => [item.unitId, item.rent.amountCents] as const));
  const leases = new Map(finances.value.items.map((item) => [item.unitId, item.leaseId] as const));
  const units: CalculatorUnit[] = building.value.units
    .filter((unit) => !unit.archived)
    .map((unit) => ({
      unitId: unit.id,
      label: unit.label,
      leased: leased.has(unit.id),
      rentCents: leased.get(unit.id) ?? null,
      leaseId: leases.get(unit.id) ?? null,
    }));
  if (units.length === 0) return null;
  return (
    <details className="rounded-lg border">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-3 p-4 text-sm font-medium">
        <span>{t("title")}</span>
        <span className="text-muted-foreground font-normal">{t("badge")}</span>
      </summary>
      <div className="p-4 pt-0">
        <RentCalculatorForm buildingId={buildingId} units={units} today={quebecToday()} />
      </div>
    </details>
  );
}
