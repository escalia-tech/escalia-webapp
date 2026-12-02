import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";
import { getServerEnv } from "@/server/config/env";

import { ID } from "../schemas/imports.schema";
import {
  type BatchRefusalKey,
  batchRefusalKey,
  type ImportFile,
  importFileSchema,
  type LeaseFileReason,
  leaseBatchListSchema,
  leaseBatchSchema,
  leaseExtractionSchema,
  parseLeaseFile,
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
