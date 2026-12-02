import { z } from "zod";

/** FR-PORT-03 BR-3: where each file of a batch stands. */
export const FILE_STATES = [
  "UPLOADED",
  "READING",
  "NEEDS_REVIEW",
  "READY",
  "IMPORTED",
  "FAILED",
  "DUPLICATE",
  "SKIPPED",
] as const;
export type FileState = (typeof FILE_STATES)[number];
export const OCR_FAILURES = [
  "UNREADABLE_FILE",
  "TOO_MANY_PAGES",
  "ENCRYPTED_PDF",
  "ENGINE_TIMEOUT",
  "ENGINE_ERROR",
] as const;
/** BR-1: 50 signed leases per batch, 15 MB each, PDF or a JPEG or PNG photo. */
export const MAX_LEASE_FILES = 50;
export const MAX_LEASE_BYTES = 15 * 1024 * 1024;
const ACCEPTED = /\.(pdf|jpe?g|png)$/i;

const countsSchema = z.object({
  files: z.number().int(),
  reading: z.number().int(),
  needsReview: z.number().int(),
  ready: z.number().int(),
  imported: z.number().int(),
  failed: z.number().int(),
  duplicate: z.number().int(),
  skipped: z.number().int(),
});
export type BatchCounts = z.infer<typeof countsSchema>;

export const importFileSchema = z.object({
  id: z.string(),
  batchId: z.string(),
  fileName: z.string(),
  state: z.enum(FILE_STATES),
  failure: z.enum(OCR_FAILURES).nullish(),
  pages: z.number().int().nullish(),
  missing: z.number().int(),
  uncertain: z.number().int(),
  createdAt: z.string(),
});
export type ImportFile = z.infer<typeof importFileSchema>;

export const leaseBatchSchema = z.object({
  id: z.string(),
  state: z.enum(["OPEN", "DONE"]),
  counts: countsSchema,
  files: z.array(importFileSchema),
  createdAt: z.string(),
  finishedAt: z.string().nullish(),
});
export type LeaseBatch = z.infer<typeof leaseBatchSchema>;

export const leaseBatchListSchema = z.object({
  items: z.array(
    z.object({ id: z.string(), state: z.enum(["OPEN", "DONE"]), counts: countsSchema, createdAt: z.string() }),
  ),
});
export type LeaseBatchList = z.infer<typeof leaseBatchListSchema>;

export const FIELD_PATHS = [
  "address",
  "unit",
  "city",
  "postal_code",
  "rooms",
  "tenant_1_name",
  "tenant_1_email",
  "tenant_1_phone",
  "tenant_1_address",
  "start_date",
  "end_date",
  "rent",
  "due_day",
] as const;

export const extractedFieldSchema = z.object({
  path: z.string(),
  value: z.string().nullish(),
  confidence: z.enum(["HIGH", "LOW"]).nullish(),
  status: z.enum(["EXTRACTED", "UNCERTAIN", "MISSING"]),
  required: z.boolean(),
  verified: z.boolean(),
  source: z
    .object({ page: z.number().int(), x: z.number(), y: z.number(), width: z.number(), height: z.number() })
    .nullish(),
});
export type ExtractedField = z.infer<typeof extractedFieldSchema>;

export const leaseExtractionSchema = z.object({
  fileId: z.string(),
  batchId: z.string(),
  fileName: z.string(),
  state: z.enum(FILE_STATES),
  failure: z.enum(OCR_FAILURES).nullish(),
  documentId: z.string().nullish(),
  formRecognized: z.boolean(),
  fields: z.array(extractedFieldSchema),
});
export type LeaseExtraction = z.infer<typeof leaseExtractionSchema>;

/** The review tabs of section 7, and which fields each shows (the others come with the next slices). */
export const REVIEW_GROUPS = [
  { key: "dwelling", paths: ["address", "unit", "city", "postal_code", "rooms"] },
  { key: "tenants", paths: ["tenant_1_name", "tenant_1_email", "tenant_1_phone", "tenant_1_address"] },
  { key: "term", paths: ["start_date", "end_date", "rent", "due_day"] },
] as const;

/** The fields of one tab, in the order of the form; a path the core did not send is left out. */
export function groupFields<P extends string>(
  fields: ExtractedField[],
  paths: readonly P[],
): Array<ExtractedField & { path: P }> {
  return paths.flatMap((path) => fields.filter((field): field is ExtractedField & { path: P } => field.path === path));
}

/** The badge of a field: a required value missing, an optional one missing, a value to check, or a value read. */
export function fieldStatusKey(
  field: ExtractedField,
): "field.required" | "field.missing" | "field.uncertain" | "field.read" {
  if (field.status === "MISSING") return field.required ? "field.required" : "field.missing";
  return field.status === "UNCERTAIN" ? "field.uncertain" : "field.read";
}

/** What the landlord still has to look at: a required value missing, or an uncertain one not verified. */
export function toComplete(fields: ExtractedField[]): number {
  return fields.filter(
    (field) => (field.status === "MISSING" && field.required) || (field.status === "UNCERTAIN" && !field.verified),
  ).length;
}

/** True while a file of the batch is still being read, so the page keeps refreshing. */
export function stillReading(batch: Pick<LeaseBatch, "files">): boolean {
  return batch.files.some((file) => file.state === "UPLOADED" || file.state === "READING");
}

export type LeaseFileReason = "file" | "size" | "type";

/** A signed lease to send: a PDF or a JPEG or PNG photo of 15 MB at most (BR-1). */
export function parseLeaseFile(raw: FormData): { ok: true; form: FormData } | { ok: false; reason: LeaseFileReason } {
  const file = raw.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, reason: "file" };
  if (file.size > MAX_LEASE_BYTES) return { ok: false, reason: "size" };
  if (!ACCEPTED.test(file.name)) return { ok: false, reason: "type" };
  const form = new FormData();
  form.set("file", file);
  return { ok: true, form };
}

const REFUSALS = {
  "imports.batch.not_found": "notFound",
  "imports.file.not_found": "notFound",
  "imports.batch.done": "done",
  "imports.batch.full": "full",
  "imports.batch.file_too_big": "size",
  "imports.batch.file_empty": "file",
  "imports.batch.file_type": "type",
  "imports.batch.file_unreadable": "unreadable",
} as const;
export type BatchRefusalKey = (typeof REFUSALS)[keyof typeof REFUSALS];

export function batchRefusalKey(code: string | undefined): BatchRefusalKey | undefined {
  return code !== undefined && code in REFUSALS ? REFUSALS[code as keyof typeof REFUSALS] : undefined;
}
