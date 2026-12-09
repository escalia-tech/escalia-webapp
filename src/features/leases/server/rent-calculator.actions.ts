"use server";

import { getLocale } from "next-intl/server";

import type { CalculatorOutcome, CalculatorUnit } from "../schemas/rent-calculator.schema";
import { computeRentIncrease, saveRentCalculation, shareRentCalculation } from "./rent-calculator.service";

export async function computeRentIncreaseAction(
  buildingId: string,
  units: CalculatorUnit[],
  workRows: number,
  form: FormData,
): Promise<CalculatorOutcome> {
  return computeRentIncrease(buildingId, units, workRows, form, await getLocale());
}

export async function saveRentCalculationAction(
  buildingId: string,
  units: CalculatorUnit[],
  workRows: number,
  form: FormData,
): Promise<CalculatorOutcome> {
  return saveRentCalculation(buildingId, units, workRows, form, await getLocale());
}

export async function shareRentCalculationAction(calculationId: string): Promise<CalculatorOutcome> {
  return shareRentCalculation(calculationId, await getLocale());
}
