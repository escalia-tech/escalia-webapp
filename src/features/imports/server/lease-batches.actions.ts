"use server";

import { getLocale } from "next-intl/server";

import type {
  Confirmation,
  ImportFile,
  LeaseBatch,
  LeaseExtraction,
  SignatureCheck,
} from "../schemas/lease-batches.schema";
import {
  changeExtractedField,
  confirmImportedLease,
  confirmImportedLeases,
  type FieldChange,
  importReadyLeases,
  inviteImportedTenants,
  type OpenOutcome,
  openLeaseBatch,
  type ReviewOutcome,
  retryImportFile,
  type SendOutcome,
  sendLeaseFile,
  skipImportFile,
} from "./lease-batches.service";

export async function openLeaseBatchAction(): Promise<OpenOutcome> {
  return openLeaseBatch(await getLocale());
}

/** One file of the drop zone; the page sends them one after the other to show a line of progress each. */
export async function sendLeaseFileAction(batchId: string, form: FormData): Promise<SendOutcome> {
  return sendLeaseFile(batchId, form, await getLocale());
}

export async function changeExtractedFieldAction(
  fileId: string,
  change: FieldChange,
): Promise<ReviewOutcome<LeaseExtraction>> {
  return changeExtractedField(fileId, change, await getLocale());
}

export async function skipImportFileAction(fileId: string): Promise<ReviewOutcome<ImportFile>> {
  return skipImportFile(fileId, await getLocale());
}

export async function retryImportFileAction(fileId: string): Promise<ReviewOutcome<ImportFile>> {
  return retryImportFile(fileId, await getLocale());
}

export async function importReadyLeasesAction(batchId: string): Promise<ReviewOutcome<LeaseBatch>> {
  return importReadyLeases(batchId, await getLocale());
}

export async function confirmImportedLeaseAction(
  leaseId: string,
  confirmation: Confirmation,
): Promise<ReviewOutcome<SignatureCheck>> {
  return confirmImportedLease(leaseId, confirmation, await getLocale());
}

export async function confirmImportedLeasesAction(batchId: string): Promise<ReviewOutcome<LeaseBatch>> {
  return confirmImportedLeases(batchId, await getLocale());
}

export async function inviteImportedTenantsAction(batchId: string): Promise<ReviewOutcome<{ sent: number }>> {
  return inviteImportedTenants(batchId, await getLocale());
}
