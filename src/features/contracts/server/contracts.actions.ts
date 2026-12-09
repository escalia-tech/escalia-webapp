"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import { addContract, addContractor, type ContractOutcome, endContract, updateContract } from "./contracts.service";

export type ContractFormState = ContractOutcome | undefined;

export async function addContractAction(
  buildingId: string,
  _previous: ContractFormState,
  form: FormData,
): Promise<ContractFormState> {
  const outcome = await addContract(buildingId, form, await getLocale());
  if (outcome.status === "saved") revalidatePath(appPage("/buildings/[id]"), "page");
  return outcome;
}

export async function updateContractAction(
  contractId: string,
  _previous: ContractFormState,
  form: FormData,
): Promise<ContractFormState> {
  const outcome = await updateContract(contractId, form, await getLocale());
  if (outcome.status === "saved") revalidatePath(appPage("/buildings/[id]"), "page");
  return outcome;
}

export async function endContractAction(
  contractId: string,
  _previous: ContractFormState,
  form: FormData,
): Promise<ContractFormState> {
  const outcome = await endContract(contractId, form, await getLocale());
  if (outcome.status === "saved") revalidatePath(appPage("/buildings/[id]"), "page");
  return outcome;
}

export async function addContractorAction(_previous: ContractFormState, form: FormData): Promise<ContractFormState> {
  const outcome = await addContractor(form, await getLocale());
  if (outcome.status === "saved") revalidatePath(appPage("/buildings/[id]"), "page");
  return outcome;
}
