"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import {
  type AcknowledgeOutcome,
  type AddAnnexOutcome,
  acknowledgeAnnex,
  addAnnex,
  type LinkOutcome,
  type SaveOutcome,
  saveBylaws,
  tenantDocumentLink,
} from "./bylaws.service";

export type BylawsFormState = SaveOutcome | undefined;

export async function saveBylawsAction(
  buildingId: string,
  _previous: BylawsFormState,
  form: FormData,
): Promise<BylawsFormState> {
  const outcome = await saveBylaws(buildingId, form, await getLocale());
  if (outcome.status === "saved") revalidatePath(appPage("/buildings/[id]/bylaws"), "page");
  return outcome;
}

export async function acknowledgeAnnexAction(leaseId: string, annexId: string): Promise<AcknowledgeOutcome> {
  const outcome = await acknowledgeAnnex(leaseId, annexId, await getLocale());
  if (outcome.status === "acknowledged") revalidatePath(appPage("/tenant/[leaseId]"), "page");
  return outcome;
}

export type AddAnnexState = AddAnnexOutcome | undefined;

export async function addAnnexAction(
  leaseId: string,
  _previous: AddAnnexState,
  form: FormData,
): Promise<AddAnnexState> {
  const outcome = await addAnnex(leaseId, form, await getLocale());
  if (outcome.status === "added") revalidatePath(appPage("/leases/[leaseId]"), "page");
  return outcome;
}

export async function tenantDocumentLinkAction(leaseId: string, documentId: string): Promise<LinkOutcome> {
  return tenantDocumentLink(leaseId, documentId, await getLocale());
}
