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
  "CLOUD_OCR_NOT_ALLOWED",
] as const;
/** BR-1: 50 signed leases per batch, 15 MB each, PDF or a JPEG or PNG photo. */
export const MAX_LEASE_FILES = 50;
export const MAX_LEASE_BYTES = 15 * 1024 * 1024;
const ACCEPTED = /\.(pdf|jpe?g|png)$/i;

const countsSchema = z.object({
  files: z.number().int(),
  toConfirm: z.number().int(),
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
  blocking: z.number().int(),
  address: z.string().nullish(),
  unit: z.string().nullish(),
  tenant: z.string().nullish(),
  leaseId: z.string().nullish(),
  confirmable: z.boolean().nullish(),
  confirmedAt: z.string().nullish(),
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
  "landlord_1_name",
  "landlord_1_email",
  "landlord_1_phone",
  "landlord_1_address",
  "landlord_2_name",
  "landlord_2_email",
  "landlord_2_phone",
  "landlord_2_address",
  "tenant_1_name",
  "tenant_1_email",
  "tenant_1_phone",
  "tenant_1_address",
  "tenant_2_name",
  "tenant_2_email",
  "tenant_2_phone",
  "tenant_2_address",
  "start_date",
  "end_date",
  "rent",
  "due_day",
  "first_payment_date",
  "payment_methods",
  "heating",
  "hot_water",
  "gas",
  "electricity",
  "water_heater",
  "water_tax",
  "snow_parking",
  "snow_balcony",
  "snow_entrance",
  "snow_stairs",
  "heating_source",
  "smoke_free",
  "land_access",
  "pets",
  "clause_f",
  "clause_f_ready",
  "clause_f_max_rent",
  "clause_g",
  "clause_g_rent",
  "clause_g_period",
  "clause_g_last_rent_on",
  "clause_g_last_rent",
  "clause_g_previous_rent",
  "clause_g_unchanged",
  "opening_balance",
  "opening_date",
  "same_building",
] as const;
export type FieldPath = (typeof FIELD_PATHS)[number];

const EXTRA_PARTY = /^(landlord|tenant)_(\d{1,2})_(name|email|phone|address)$/;

/**
 * A field of a landlord or tenant beyond the second: the lease names as many as it has, read from an annex or from
 * section H (up to 20 of each).
 */
export function extraParty(
  path: string,
): { role: "landlord" | "tenant"; n: number; part: "name" | "email" | "phone" | "address" } | undefined {
  const match = EXTRA_PARTY.exec(path);
  const n = Number(match?.[2]);
  if (!match || n < 3 || n > 20) return undefined;
  const part = match[3] === "name" || match[3] === "email" || match[3] === "phone" ? match[3] : "address";
  return { role: match[1] === "landlord" ? "landlord" : "tenant", n, part };
}

/** A path the landlord can change: a field of the form, or one of a further landlord or tenant. */
export function isFieldPath(path: string): boolean {
  return (FIELD_PATHS as readonly string[]).includes(path) || extraParty(path) !== undefined;
}

type FieldTranslate = (key: string, values?: Record<string, string | number>) => string;

/** The label of a field of the review (namespace imports.leases): its own, or "Locataire 3 : courriel". */
export function fieldLabel(t: FieldTranslate, path: string): string {
  const party = extraParty(path);
  if (party) {
    const role = t(`fields.partyRoles.${party.role}`);
    return t("fields.party", { role, n: party.n, part: t(`fields.partyParts.${party.part}`) });
  }
  const known = FIELD_PATHS.find((one) => one === path);
  return known ? t(`fields.${known}`) : path;
}

export const extractedFieldSchema = z.object({
  path: z.string(),
  value: z.string().nullish(),
  confidence: z.enum(["HIGH", "LOW"]).nullish(),
  status: z.enum(["EXTRACTED", "UNCERTAIN", "MISSING"]),
  required: z.boolean(),
  verified: z.boolean(),
  corrected: z.boolean(),
  extractedValue: z.string().nullish(),
  source: z
    .object({ page: z.number().int(), x: z.number(), y: z.number(), width: z.number(), height: z.number() })
    .nullish(),
});
export type ExtractedField = z.infer<typeof extractedFieldSchema>;

/** BR-13: what keeps a file from being created (BLOCK), or what the landlord should know (WARN). */
export const extractionCheckSchema = z.object({
  level: z.enum(["BLOCK", "WARN"]),
  code: z.string(),
  path: z.string().nullish(),
  suggestion: z.string().nullish(),
  overlap: z
    .object({
      fileId: z.string().nullish(),
      leaseId: z.string().nullish(),
      tenant: z.string().nullish(),
      startDate: z.string().nullish(),
      endDate: z.string().nullish(),
    })
    .nullish(),
});
export type ExtractionCheck = z.infer<typeof extractionCheckSchema>;

/** BR-16: one signature line of section H and what its box holds. */
export const signatureLineSchema = z.object({
  label: z.string(),
  role: z.enum(["LANDLORD", "TENANT"]),
  rank: z.number().int(),
  name: z.string().nullish(),
  verdict: z.enum(["MARK", "EMPTY", "UNSURE"]),
  signedOn: z.string().date().nullish(),
  box: z
    .object({ page: z.number().int(), x: z.number(), y: z.number(), width: z.number(), height: z.number() })
    .nullish(),
});
export type SignatureLine = z.infer<typeof signatureLineSchema>;

/** BR-18: why a lease is confirmed although a signature was not detected. */
export const CONFIRM_REASONS = ["SIGNATURE_OUTSIDE_BOX", "SIGNATURE_PAGE_MISSING", "PAPER_COPY_KEPT", "OTHER"] as const;
export type ConfirmReason = (typeof CONFIRM_REASONS)[number];
/** "Autre" needs this much text. */
export const MIN_REASON_TEXT = 10;

/** The signature panel of an imported lease (BR-16, BR-17). */
export const signatureCheckSchema = z.object({
  leaseId: z.string(),
  fileId: z.string().nullish(),
  leaseStatus: z.string(),
  lines: z.array(signatureLineSchema),
  confirmable: z.boolean(),
  confirmedAt: z.string().nullish(),
  confirmedBy: z.string().nullish(),
  reason: z.enum(CONFIRM_REASONS).nullish(),
  reasonText: z.string().nullish(),
  openingBalanceCents: z.number().int().nullish(),
  openingDate: z.string().nullish(),
});
export type SignatureCheck = z.infer<typeof signatureCheckSchema>;

/**
 * BR-17, BR-18: a reason is needed when a line is neither detected nor verified by eye (only an UNSURE line can be),
 * and always for a lease without lines (a spreadsheet import).
 */
export function needsReason(lines: SignatureLine[], verified: readonly string[]): boolean {
  return (
    lines.length === 0 ||
    lines.some((line) => line.verdict !== "MARK" && !(line.verdict === "UNSURE" && verified.includes(line.label)))
  );
}

/** The line's title: "Locateur" or "Locataire 1", with the name read when there is one. */
export function lineTitleKey(line: Pick<SignatureLine, "role">): "lineRoles.LANDLORD" | "lineRoles.TENANT" {
  return `lineRoles.${line.role}`;
}

export type Confirmation = {
  statement: boolean;
  verifiedLines: string[];
  reason?: ConfirmReason | null;
  reasonText?: string | null;
  /** BR-23: what the tenant owes as of openingDate (negative for a credit); undefined keeps the review's. */
  openingBalanceCents?: number | null;
  openingDate?: string | null;
};

const MONEY = /^(-)?\s*(\d{1,7})(?:[.,](\d{1,2}))?\s*\$?$/;

/** BR-23: the opening balance typed at confirmation, in cents; "" is 0, anything else unreadable is undefined. */
export function openingBalanceCents(typed: string): number | undefined {
  const clean = typed.replace(/[\s\u00a0]/g, "");
  if (clean === "") return 0;
  const match = MONEY.exec(clean);
  if (!match) return undefined;
  const cents = Number(match[2]) * 100 + Number((match[3] ?? "0").padEnd(2, "0"));
  return match[1] ? -cents : cents;
}

/** The amount in cents as the landlord types it back ("120,50"). */
export function centsText(cents: number | null | undefined): string {
  const value = cents ?? 0;
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

/** Section D: the ways to pay a lease may tick, and how the core writes them in the field payment_methods. */
export const LEASE_PAY_METHODS = ["CASH", "CHEQUE", "ELECTRONIC_TRANSFER"] as const;
export type LeasePayMethod = (typeof LEASE_PAY_METHODS)[number];

/** The ways to pay a value of payment_methods names, in the order of the form; unknown words are left out. */
export function payMethods(value: string | null | undefined): LeasePayMethod[] {
  const named = (value ?? "").split(/[,;/]/).map((part) =>
    part
      .trim()
      .toUpperCase()
      .replace(/[\s-]+/g, "_"),
  );
  const alias: Record<string, LeasePayMethod> = { INTERAC: "ELECTRONIC_TRANSFER" };
  return LEASE_PAY_METHODS.filter((method) => named.some((name) => (alias[name] ?? name) === method));
}

/** The steps of "Prêt à percevoir les loyers" (FR-PORT-03 BR-30), in the order the landlord takes them. */
export type CollectStep = "imported" | "confirmed" | "depositEmail" | "instructions" | "invite";

/**
 * FR-PORT-03 BR-30: what still stands between the batch and the first rent paid through Escalia. The leases are
 * created, then confirmed signed (with their opening balances), the Interac deposit email is verified, the Interac
 * instructions are written, and the tenants are invited.
 */
export function collectSteps(input: {
  counts: Pick<BatchCounts, "files" | "imported" | "toConfirm" | "ready" | "needsReview" | "reading" | "failed">;
  depositVerified: boolean;
  interacInstructions: boolean;
}): Array<{ step: CollectStep; done: boolean }> {
  const { counts } = input;
  const open = counts.ready + counts.needsReview + counts.reading + counts.failed;
  const imported = counts.imported > 0 && open === 0;
  const confirmed = counts.imported > 0 && counts.toConfirm === 0;
  return [
    { step: "imported", done: imported },
    { step: "confirmed", done: confirmed },
    { step: "depositEmail", done: input.depositVerified },
    { step: "instructions", done: input.interacInstructions },
    { step: "invite", done: false },
  ];
}

/** What the form may send: the statement ticked, and "Autre" with at least 10 characters (BR-17, BR-18). */
export function confirmationProblem(confirmation: Confirmation): "statement" | "reasonText" | undefined {
  if (!confirmation.statement) return "statement";
  if (confirmation.reason === "OTHER" && (confirmation.reasonText ?? "").trim().length < MIN_REASON_TEXT) {
    return "reasonText";
  }
  return undefined;
}

export const leaseExtractionSchema = z.object({
  fileId: z.string(),
  batchId: z.string(),
  fileName: z.string(),
  state: z.enum(FILE_STATES),
  failure: z.enum(OCR_FAILURES).nullish(),
  documentId: z.string().nullish(),
  formRecognized: z.boolean(),
  fields: z.array(extractedFieldSchema),
  checks: z.array(extractionCheckSchema),
  signatures: z.array(signatureLineSchema).default([]),
  leaseId: z.string().nullish(),
});
export type LeaseExtraction = z.infer<typeof leaseExtractionSchema>;

/** The review tabs of section 7, and which fields each shows (the others come with the next slices). */
export const REVIEW_GROUPS = [
  { key: "dwelling", paths: ["address", "unit", "city", "postal_code", "rooms"] },
  {
    key: "landlords",
    paths: [
      "landlord_1_name",
      "landlord_1_email",
      "landlord_1_phone",
      "landlord_1_address",
      "landlord_2_name",
      "landlord_2_email",
      "landlord_2_phone",
      "landlord_2_address",
    ],
  },
  {
    key: "tenants",
    paths: [
      "tenant_1_name",
      "tenant_1_email",
      "tenant_1_phone",
      "tenant_1_address",
      "tenant_2_name",
      "tenant_2_email",
      "tenant_2_phone",
      "tenant_2_address",
    ],
  },
  {
    key: "term",
    paths: [
      "start_date",
      "end_date",
      "rent",
      "due_day",
      "first_payment_date",
      "payment_methods",
      "opening_balance",
      "opening_date",
    ],
  },
  {
    key: "services",
    paths: [
      "heating",
      "hot_water",
      "gas",
      "electricity",
      "water_heater",
      "water_tax",
      "snow_parking",
      "snow_balcony",
      "snow_entrance",
      "snow_stairs",
      "heating_source",
      "smoke_free",
      "land_access",
      "pets",
    ],
  },
  {
    key: "clauses",
    paths: [
      "clause_f",
      "clause_f_ready",
      "clause_f_max_rent",
      "clause_g",
      "clause_g_rent",
      "clause_g_period",
      "clause_g_last_rent_on",
      "clause_g_last_rent",
      "clause_g_previous_rent",
      "clause_g_unchanged",
    ],
  },
] as const;

/**
 * The paths of one tab: its own, then, on the landlords and tenants tabs, those of every further landlord or tenant
 * the core sent, in its order.
 */
export function reviewPaths(group: (typeof REVIEW_GROUPS)[number], fields: ExtractedField[]): string[] {
  const roles: Record<string, string> = { landlords: "landlord", tenants: "tenant" };
  const role = roles[group.key];
  const more = fields.map((field) => field.path).filter((path) => role && extraParty(path)?.role === role);
  return [...group.paths, ...more];
}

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

/** A file whose fields can still be changed (BR-12): not yet created, set aside or being read. */
export function editable(state: FileState): boolean {
  return state === "NEEDS_REVIEW" || state === "READY" || state === "FAILED";
}

const CHECK_CODES = [
  "not_tal_form",
  "no_contact",
  "required",
  "invalid",
  "uncertain",
  "overlap",
  "overlap_lease",
  "same_building",
  "email_slip",
  "rescan",
] as const;
export type CheckKey = `checks.${(typeof CHECK_CODES)[number] | "refused"}`;

/** The message of a check; any other code is a refusal met when the lease was created (BR-15). */
export function checkKey(check: Pick<ExtractionCheck, "code">): CheckKey {
  return (CHECK_CODES as readonly string[]).includes(check.code)
    ? `checks.${check.code as (typeof CHECK_CODES)[number]}`
    : "checks.refused";
}

/** The period of an overlapping lease, "2027-07-01 – 2028-06-30", with a dash for a date not read. */
export function period(overlap: { startDate?: string | null; endDate?: string | null }): string {
  return `${overlap.startDate ?? "?"} – ${overlap.endDate ?? "?"}`;
}

/** Where an overlapping lease can be opened: the other file of the batch, or the lease already in Escalia. */
export function overlapHref(overlap: { fileId?: string | null; leaseId?: string | null }): `/${string}` | undefined {
  if (overlap.leaseId) return `/leases/${overlap.leaseId}`;
  return overlap.fileId ? `/imports/leases/files/${overlap.fileId}` : undefined;
}

/** Section 7: the files of a batch grouped by building address, in the order of the first file of each address. */
export function byAddress(files: ImportFile[]): Array<{ address: string | undefined; files: ImportFile[] }> {
  const groups = new Map<string | undefined, ImportFile[]>();
  for (const file of files) {
    const key = file.address ?? undefined;
    groups.set(key, [...(groups.get(key) ?? []), file]);
  }
  return Array.from(groups, ([address, grouped]) => ({ address, files: grouped }));
}

const REVIEW_REFUSALS = {
  "imports.batch.not_found": "notFound",
  "imports.file.not_found": "notFound",
  "imports.batch.done": "done",
  "imports.file.closed": "closed",
  "imports.file.not_failed": "notFailed",
  "imports.field.unknown": "unknown",
  "imports.lease.not_found": "leaseNotFound",
  "imports.lease.not_recorded": "notRecorded",
  "imports.signatures.missing": "signaturesMissing",
  "imports.confirm.statement": "statement",
  "imports.confirm.reason_text": "reasonText",
} as const;
export type ReviewRefusalKey = (typeof REVIEW_REFUSALS)[keyof typeof REVIEW_REFUSALS];

export function reviewRefusalKey(code: string | undefined): ReviewRefusalKey | undefined {
  return code !== undefined && code in REVIEW_REFUSALS
    ? REVIEW_REFUSALS[code as keyof typeof REVIEW_REFUSALS]
    : undefined;
}

/** The message key of a review action that did not go through: what the core refused, or a generic failure. */
export function reviewFailureKey(outcome: {
  status: string;
  reason?: ReviewRefusalKey | undefined;
}): `reviewRefusals.${ReviewRefusalKey}` | "refused" {
  return outcome.status === "refused" && outcome.reason ? `reviewRefusals.${outcome.reason}` : "refused";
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

/** A field that still needs the landlord: a required value missing, or an uncertain one not verified (BR-8, BR-14). */
export function needsLook(field: ExtractedField): boolean {
  return (field.status === "MISSING" && field.required) || (field.status === "UNCERTAIN" && !field.verified);
}

/**
 * "Champ suivant à compléter": the first field after {@code after}, in the order of the tabs, that still needs the
 * landlord; it wraps around to the start. Undefined when none is left.
 */
export function nextToComplete(
  fields: ExtractedField[],
  after?: string,
): { group: (typeof REVIEW_GROUPS)[number]["key"]; path: string } | undefined {
  const ordered = REVIEW_GROUPS.flatMap((group) =>
    groupFields(fields, reviewPaths(group, fields)).map((field) => ({ group: group.key, field })),
  );
  const start = after === undefined ? 0 : ordered.findIndex((one) => one.field.path === after) + 1;
  const rotated = [...ordered.slice(start), ...ordered.slice(0, start)];
  const found = rotated.find((one) => needsLook(one.field) && one.field.path !== after);
  return found ? { group: found.group, path: found.field.path } : undefined;
}

const TO_REVIEW: FileState[] = ["NEEDS_REVIEW", "FAILED", "READY"];

/**
 * "Enregistrer et passer au suivant": the next file of the batch still to review (needing a look first, then ready),
 * after the current one and wrapping around; undefined when none is left.
 */
export function nextFileToReview(files: ImportFile[], currentId: string): string | undefined {
  const index = files.findIndex((file) => file.id === currentId);
  const rotated = [...files.slice(index + 1), ...files.slice(0, Math.max(index, 0))].filter(
    (file) => file.id !== currentId,
  );
  const urgent = rotated.find((file) => file.state === "NEEDS_REVIEW" || file.state === "FAILED");
  return (urgent ?? rotated.find((file) => TO_REVIEW.includes(file.state)))?.id;
}

/** Pixels per PDF point on a page image the core renders (getImportFilePage). */
export const PAGE_SCALE = 1.5;

export type SourceBox = { page: number; x: number; y: number; width: number; height: number };

/** Where the source box sits on the page image, in percent of its size, so it follows the image when it scales. */
export function boxPercent(
  box: SourceBox,
  image: { width: number; height: number },
): { left: string; top: string; width: string; height: string } | undefined {
  if (image.width <= 0 || image.height <= 0) return undefined;
  const percent = (value: number, size: number) => `${((value * PAGE_SCALE * 100) / size).toFixed(2)}%`;
  return {
    left: percent(box.x, image.width),
    top: percent(box.y, image.height),
    width: percent(box.width, image.width),
    height: percent(box.height, image.height),
  };
}

/** CSS crop offsets for showing a source box from the full-page image inside a box-sized viewport. */
export function signatureCropStyle(
  box: SourceBox,
  image: { width: number; height: number },
): { width: string; height: string; left: string; top: string } {
  const percent = (value: number) => `${value.toFixed(2)}%`;
  return {
    width: percent((image.width / box.width) * 100),
    height: percent((image.height / box.height) * 100),
    left: percent((-box.x / box.width) * 100),
    top: percent((-box.y / box.height) * 100),
  };
}

/** The address of the kept PDF, or of one of its pages as an image, through the webapp (same origin, never cached). */
export function fileContentHref(fileId: string, page?: number): string {
  const query = new URLSearchParams({ fileId });
  if (page !== undefined) query.set("page", String(page));
  return `/api/bff/imports/file?${query.toString()}`;
}

/** BR-22: the leases of the batch already confirmed SIGNED, whose tenants "Inviter les locataires" can reach. */
export function confirmedCount(counts: Pick<BatchCounts, "imported" | "toConfirm">): number {
  return Math.max(0, counts.imported - counts.toConfirm);
}

export const batchInvitationsSchema = z.object({ sent: z.number().int() });

/** One value of the review in the order of the tabs, with the tab it sits on. */
export type QueuedField = { group: (typeof REVIEW_GROUPS)[number]["key"]; field: ExtractedField };

/** Every field of the review, tab after tab, in the order of the form (FR-PORT-03 section 7). */
export function orderedFields(fields: ExtractedField[]): QueuedField[] {
  return REVIEW_GROUPS.flatMap((group) =>
    groupFields(fields, reviewPaths(group, fields)).map((field) => ({ group: group.key, field })),
  );
}

/**
 * The check strip (FR-PORT-03 section 7, Kevo 2026-12-18): the values left to look at, in the order of the tabs; where
 * the landlord stands among them; and how many values were read without a doubt.
 */
export function checkQueue(
  fields: ExtractedField[],
  current?: string,
): { queue: QueuedField[]; at: number; read: number } {
  const queue = orderedFields(fields).filter((one) => needsLook(one.field));
  const index = queue.findIndex((one) => one.field.path === current);
  return {
    queue,
    at: Math.max(index, 0),
    read: fields.filter((field) => field.status === "EXTRACTED" || (field.status === "UNCERTAIN" && field.verified))
      .length,
  };
}

/** What "C'est bon, suivant" sends for a value: the text typed, its check as verified, or nothing it could take. */
export function acceptance(
  field: ExtractedField,
  typed: string | undefined,
): { path: string; value: string } | { path: string; verified: true } | undefined {
  if (typed !== undefined && typed.trim() !== "") return { path: field.path, value: typed };
  if (field.status === "UNCERTAIN" && field.value) return { path: field.path, verified: true };
  return undefined;
}

/** The colour of a value's box on the lease page: the one in hand, one to look at, or one read. */
export function boxTone(field: ExtractedField, current?: string): "current" | "look" | "read" {
  if (field.path === current) return "current";
  return needsLook(field) ? "look" : "read";
}

/** The values read on one page of the lease, each with its box, for the outlines over the page image. */
export function boxesOnPage(fields: ExtractedField[], page: number): Array<ExtractedField & { source: SourceBox }> {
  return fields.filter(
    (field): field is ExtractedField & { source: SourceBox } => field.source?.page === page && Boolean(field.value),
  );
}

/**
 * The value under a click on the page image (a point in the image's own pixels): the smallest box holding it, a few
 * pixels of slack around each box, so a click lands on a value however small its box is drawn.
 */
export function boxAt(
  fields: ExtractedField[],
  page: number,
  point: { x: number; y: number },
  slack = 4,
): string | undefined {
  const holding = boxesOnPage(fields, page).filter(({ source }) => {
    const left = source.x * PAGE_SCALE - slack;
    const top = source.y * PAGE_SCALE - slack;
    return (
      point.x >= left &&
      point.x <= left + source.width * PAGE_SCALE + 2 * slack &&
      point.y >= top &&
      point.y <= top + source.height * PAGE_SCALE + 2 * slack
    );
  });
  holding.sort((a, b) => a.source.width * a.source.height - b.source.width * b.source.height);
  return holding[0]?.path;
}

/** The page the lease opens on beside the review: where the value in hand was read, else the first page read. */
export function shownPage(fields: ExtractedField[], current?: string): number | undefined {
  const own = fields.find((field) => field.path === current)?.source?.page;
  if (own !== undefined) return own;
  const pages = fields.flatMap((field) => (field.source ? [field.source.page] : []));
  return pages.length > 0 ? Math.min(...pages) : undefined;
}
