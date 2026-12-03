import "server-only";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type BuildingContracts,
  buildingContractsSchema,
  type Contractor,
  contractorsSchema,
  type InvalidReason,
  parseContractForm,
  parseContractorForm,
  parseEndForm,
} from "../schemas/contracts.schema";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The recurring contracts of one building and their monthly cost (FR-PORT-06). The core owns every rule. */
export function fetchBuildingContracts(buildingId: string, language: string): Promise<BuildingContracts> {
  if (!ID.test(buildingId)) throw new ApplicationError("resource.not_found", "Building not found");
  return fetchBffPage("contracts.building", `/pages/buildings/${buildingId}/contracts`, buildingContractsSchema, {
    language,
  });
}

export async function fetchContractors(language: string): Promise<Contractor[]> {
  return (await fetchBffPage("contracts.contractors", "/pages/contractors", contractorsSchema, { language })).items;
}

export type ContractOutcome =
  | { status: "saved" }
  | { status: "invalid"; reason: InvalidReason }
  | { status: "refused"; message: string | undefined };

/** Adds a contract that covers the whole building. */
export async function addContract(buildingId: string, form: FormData, language: string): Promise<ContractOutcome> {
  if (!ID.test(buildingId)) return { status: "invalid", reason: "id" };
  const parsed = parseContractForm(form, buildingId);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const result = await postBffAction("contracts.save", "/actions/save-service-contract", parsed.body, language);
  return result.ok ? { status: "saved" } : { status: "refused", message: result.message };
}

/** Changes the one contract, wherever it is edited from; the buildings and shares are those ticked (BR-11, AC-N3). */
export async function updateContract(contractId: string, form: FormData, language: string): Promise<ContractOutcome> {
  if (!ID.test(contractId)) return { status: "invalid", reason: "id" };
  const parsed = parseContractForm(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const result = await postBffAction(
    "contracts.update",
    `/actions/save-service-contract/${contractId}`,
    parsed.body,
    language,
  );
  return result.ok ? { status: "saved" } : { status: "refused", message: result.message };
}

/** Ends a contract on a date; the core refuses a date before the start. */
export async function endContract(contractId: string, form: FormData, language: string): Promise<ContractOutcome> {
  if (!ID.test(contractId)) return { status: "invalid", reason: "id" };
  const parsed = parseEndForm(form);
  if (!parsed.ok) return { status: "invalid", reason: "endedOn" };
  const result = await postBffAction(
    "contracts.end",
    `/actions/end-service-contract/${contractId}`,
    parsed.body,
    language,
  );
  return result.ok ? { status: "saved" } : { status: "refused", message: result.message };
}

/** Adds a contractor so a contract can name them. */
export async function addContractor(form: FormData, language: string): Promise<ContractOutcome> {
  const parsed = parseContractorForm(form);
  if (!parsed.ok) return { status: "invalid", reason: "name" };
  const result = await postBffAction("contracts.contractor", "/actions/save-contractor", parsed.body, language);
  return result.ok ? { status: "saved" } : { status: "refused", message: result.message };
}
