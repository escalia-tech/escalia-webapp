import "server-only";

import { postBffAction } from "@/server/bff-pages/client";

import {
  type CalculatorOutcome,
  type CalculatorUnit,
  parseCalculatorForm,
  rentCalculationResultSchema,
  savedRentCalculationSchema,
} from "../schemas/rent-calculator.schema";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function refused(result: { ok: false; message: string | undefined }): CalculatorOutcome {
  return { status: "refused", message: result.message };
}

/** "Calculer": the core computes every line (FR-REN-02); the result is shown, nothing is saved yet. */
export async function computeRentIncrease(
  buildingId: string,
  units: CalculatorUnit[],
  workRows: number,
  form: FormData,
  language: string,
): Promise<CalculatorOutcome> {
  if (!ID.test(buildingId)) return { status: "invalid", reason: "date", field: "buildingId" };
  const parsed = parseCalculatorForm(form, buildingId, units, workRows);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason, field: parsed.field };
  const result = await postBffAction(
    "renewals.rentCalculator.compute",
    "/actions/compute-rent-increase",
    parsed.body,
    language,
  );
  if (!result.ok) return refused(result);
  const body = rentCalculationResultSchema.safeParse(result.body);
  return body.success ? { status: "computed", result: body.data } : { status: "refused", message: undefined };
}

/** "Enregistrer": the core keeps the inputs, the result and the pack version; a reopened calculation is never redone. */
export async function saveRentCalculation(
  buildingId: string,
  units: CalculatorUnit[],
  workRows: number,
  form: FormData,
  language: string,
): Promise<CalculatorOutcome> {
  if (!ID.test(buildingId)) return { status: "invalid", reason: "date", field: "buildingId" };
  const parsed = parseCalculatorForm(form, buildingId, units, workRows);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason, field: parsed.field };
  const result = await postBffAction(
    "renewals.rentCalculator.save",
    "/actions/save-rent-calculation",
    { input: parsed.body, documentIds: [] },
    language,
  );
  if (!result.ok) return refused(result);
  const body = savedRentCalculationSchema.safeParse(result.body);
  return body.success ? { status: "saved", saved: body.data } : { status: "refused", message: undefined };
}

/** "Partager avec les locataires": a PDF summary is filed in each lease's documents (BR-6). */
export async function shareRentCalculation(calculationId: string, language: string): Promise<CalculatorOutcome> {
  if (!ID.test(calculationId)) return { status: "invalid", reason: "date", field: "calculationId" };
  const result = await postBffAction(
    "renewals.rentCalculator.share",
    `/actions/share-rent-calculation/${calculationId}`,
    {},
    language,
  );
  if (!result.ok) return refused(result);
  const body = savedRentCalculationSchema.safeParse(result.body);
  return body.success ? { status: "saved", saved: body.data } : { status: "refused", message: undefined };
}
