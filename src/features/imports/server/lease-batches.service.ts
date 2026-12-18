import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";
import { getServerEnv } from "@/server/config/env";

import { ID } from "../schemas/imports.schema";
import {
  type BatchRefusalKey,
  batchInvitationsSchema,
  batchRefusalKey,
  type Confirmation,
  confirmationProblem,
  type ImportFile,
  importFileSchema,
  isFieldPath,
  type LeaseBatch,
  type LeaseExtraction,
  type LeaseFileReason,
  leaseBatchListSchema,
  leaseBatchSchema,
  leaseExtractionSchema,
  parseLeaseFile,
  type ReviewRefusalKey,
  reviewRefusalKey,
  type SignatureCheck,
  signatureCheckSchema,
} from "../schemas/lease-batches.schema";

export function fetchLeaseBatches(language: string) {
  return fetchBffPage("imports.lease-batches", "/pages/imports/lease-batches", leaseBatchListSchema, { language });
}

export function fetchLeaseBatch(batchId: string, language: string) {
  return fetchBffPage(
    "imports.lease-batch",
    `/pages/imports/batches/${encodeURIComponent(batchId)}`,
    leaseBatchSchema,
    { language },
  );
}

export function fetchLeaseExtraction(fileId: string, language: string) {
  return fetchBffPage(
    "imports.lease-file",
    `/pages/imports/files/${encodeURIComponent(fileId)}`,
    leaseExtractionSchema,
    {
      language,
    },
  );
}

export type OpenOutcome = { status: "done"; batchId: string } | { status: "refused"; message: string | undefined };

/** Opens an empty batch; its files are then sent one by one. */
export async function openLeaseBatch(language: string): Promise<OpenOutcome> {
  const result = await postBffAction("imports.open-batch", "/actions/open-lease-batch", {}, language);
  if (!result.ok) return { status: "refused", message: result.message };
  const batch = leaseBatchSchema.safeParse(result.body);
  return batch.success ? { status: "done", batchId: batch.data.id } : { status: "refused", message: undefined };
}

export type SendOutcome =
  | { status: "done"; file: ImportFile }
  | { status: "invalid"; reason: LeaseFileReason | "id" }
  | { status: "refused"; reason: BatchRefusalKey | undefined; message: string | undefined };

/** Sends one signed lease of the batch; the core keeps it and reads it in the background (BR-2, BR-4). */
export async function sendLeaseFile(batchId: string, raw: FormData, language: string): Promise<SendOutcome> {
  if (!ID.test(batchId)) return { status: "invalid", reason: "id" };
  const parsed = parseLeaseFile(raw);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const result = await postBffAction(
    "imports.upload-lease",
    `/actions/upload-lease-batch/${batchId}`,
    parsed.form,
    language,
    undefined,
    getServerEnv().importUploadTimeoutMs,
  );
  if (!result.ok) return { status: "refused", reason: batchRefusalKey(result.code), message: result.message };
  const file = importFileSchema.safeParse(result.body);
  return file.success
    ? { status: "done", file: file.data }
    : { status: "refused", reason: undefined, message: undefined };
}

export type ReviewOutcome<T> =
  | { status: "done"; value: T }
  | { status: "invalid" }
  | { status: "refused"; reason: ReviewRefusalKey | undefined; message: string | undefined };

type Schema<T> = { safeParse(body: unknown): { success: true; data: T } | { success: false } };

async function review<T>(
  operation: string,
  path: `/actions/${string}`,
  body: unknown,
  schema: Schema<T>,
  language: string,
): Promise<ReviewOutcome<T>> {
  const result = await postBffAction(operation, path, body, language);
  if (!result.ok) return { status: "refused", reason: reviewRefusalKey(result.code), message: result.message };
  const parsed = schema.safeParse(result.body);
  return parsed.success
    ? { status: "done", value: parsed.data }
    : { status: "refused", reason: undefined, message: undefined };
}

export type FieldChange = { path: string; value?: string | null; verified?: boolean };

/** BR-12 and BR-14: a value typed or "Valeur vérifiée" ticked; the core saves it and runs the checks again. */
export function changeExtractedField(
  fileId: string,
  change: FieldChange,
  language: string,
): Promise<ReviewOutcome<LeaseExtraction>> {
  if (!ID.test(fileId) || !isFieldPath(change.path)) {
    return Promise.resolve({ status: "invalid" });
  }
  const typed = change.value !== undefined;
  const body = typed ? { path: change.path, value: change.value?.trim() || null } : change;
  return review(
    typed ? "imports.set-field" : "imports.verify-field",
    `/actions/${typed ? "set" : "verify"}-extracted-field/${fileId}`,
    body,
    leaseExtractionSchema,
    language,
  );
}

/** "Mettre de côté": the file is left out of the batch. */
export function skipImportFile(fileId: string, language: string): Promise<ReviewOutcome<ImportFile>> {
  if (!ID.test(fileId)) return Promise.resolve({ status: "invalid" });
  return review("imports.skip-file", `/actions/skip-import-file/${fileId}`, {}, importFileSchema, language);
}

/** "Relire": an unreadable file is read again. */
export function retryImportFile(fileId: string, language: string): Promise<ReviewOutcome<ImportFile>> {
  if (!ID.test(fileId)) return Promise.resolve({ status: "invalid" });
  return review("imports.retry-file", `/actions/retry-import-file/${fileId}`, {}, importFileSchema, language);
}

/** BR-15 "Importer les baux prêts": the core creates a lease for each READY file. */
export function importReadyLeases(batchId: string, language: string): Promise<ReviewOutcome<LeaseBatch>> {
  if (!ID.test(batchId)) return Promise.resolve({ status: "invalid" });
  return review("imports.create-leases", `/actions/import-ready-leases/${batchId}`, {}, leaseBatchSchema, language);
}

/** BR-16: the signature panel of an imported lease. */
export function fetchSignatureCheck(leaseId: string, language: string) {
  return fetchBffPage(
    "imports.signatures",
    `/pages/imports/leases/${encodeURIComponent(leaseId)}/signatures`,
    signatureCheckSchema,
    { language },
  );
}

/** BR-17, BR-18: "Confirmer le bail signé", or "Confirmer malgré tout" with a reason. */
export function confirmImportedLease(
  leaseId: string,
  confirmation: Confirmation,
  language: string,
): Promise<ReviewOutcome<SignatureCheck>> {
  if (!ID.test(leaseId)) return Promise.resolve({ status: "invalid" });
  const problem = confirmationProblem(confirmation);
  if (problem) return Promise.resolve({ status: "refused", reason: problem, message: undefined });
  const body = {
    statement: true,
    verifiedLines: confirmation.verifiedLines,
    reason: confirmation.reason ?? null,
    reasonText: confirmation.reason ? confirmation.reasonText?.trim() || null : null,
    ...(confirmation.openingBalanceCents === undefined || confirmation.openingBalanceCents === null
      ? {}
      : {
          openingBalanceCents: confirmation.openingBalanceCents,
          openingDate: confirmation.openingDate ? confirmation.openingDate : null,
        }),
  };
  return review(
    "imports.confirm-lease",
    `/actions/confirm-imported-lease/${leaseId}`,
    body,
    signatureCheckSchema,
    language,
  );
}

/** BR-20 "Confirmer les {n} baux signés": every imported lease of the batch whose signatures were all detected. */
export function confirmImportedLeases(batchId: string, language: string): Promise<ReviewOutcome<LeaseBatch>> {
  if (!ID.test(batchId)) return Promise.resolve({ status: "invalid" });
  return review(
    "imports.confirm-leases",
    `/actions/confirm-imported-leases/${batchId}`,
    {},
    leaseBatchSchema,
    language,
  );
}

/** BR-22 "Inviter les locataires": the tenants of the confirmed leases of the batch; how many invitations went out. */
export function inviteImportedTenants(batchId: string, language: string): Promise<ReviewOutcome<{ sent: number }>> {
  if (!ID.test(batchId)) return Promise.resolve({ status: "invalid" });
  return review(
    "imports.invite-tenants",
    `/actions/invite-imported-tenants/${batchId}`,
    {},
    batchInvitationsSchema,
    language,
  );
}
