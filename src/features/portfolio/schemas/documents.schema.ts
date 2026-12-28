import { z } from "zod";

/** The documents panel of escalia-bff (`DocumentsPage` in `pages.yaml`); the items are the core's own shape. */
export const SUBJECT_TYPES = ["BUILDING", "UNIT", "LEASE", "ARREARS_CASE"] as const;
export type PanelSubject = (typeof SUBJECT_TYPES)[number];
export const DOCUMENT_SUBJECT_TYPES = [
  "ORGANIZATION",
  "BUILDING",
  "UNIT",
  "LEASE",
  "PERSON",
  "REPAIR_REQUEST",
  "ARREARS_CASE",
  "APPLICATION",
  "EQUIPMENT",
  "IMPORT_BATCH",
] as const;
export type DocumentSubjectType = (typeof DOCUMENT_SUBJECT_TYPES)[number];

/** Categories a landlord can file a building or unit document under (FR-DOC-01 BR-2). */
export const CATEGORIES = [
  "LEASE",
  "NOTICE",
  "AGREEMENT",
  "RECEIPT",
  "CORRESPONDENCE",
  "EVIDENCE",
  "REPAIR_MEDIA",
  "MAINTENANCE",
  "INSURANCE",
  "BUILDING_RECORDS",
  "APPLICATION",
  "IDENTITY",
  "OTHER",
] as const;
export type DocumentCategory = (typeof CATEGORIES)[number];

/** 25 MB, the core's limit: refused here first so a big file is not sent for nothing. */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const documentSummarySchema = z.object({
  id: z.string(),
  subjectType: z.enum(DOCUMENT_SUBJECT_TYPES),
  subjectId: z.string(),
  category: z.enum(CATEGORIES),
  title: z.string(),
  origin: z.enum(["UPLOADED", "GENERATED", "SIGNED"]),
  visibility: z.enum(["LANDLORD_ONLY", "LEASE_PARTIES", "PERSON"]),
  currentVersion: z.number().int(),
  sizeBytes: z.number(),
  createdAt: z.string(),
  contentDestroyed: z.boolean(),
  onLegalHold: z.boolean(),
});
export type DocumentSummary = z.infer<typeof documentSummarySchema>;

const holdSchema = z.object({
  id: z.string(),
  reason: z.string(),
  placedAt: z.string(),
  expiresOn: z.string(),
  liftedAt: z.string().nullish(),
});
export type LegalHold = z.infer<typeof holdSchema>;

export const documentsPageSchema = z.object({
  subjectType: z.enum(SUBJECT_TYPES),
  subjectId: z.string(),
  total: z.number().int(),
  usage: z.object({ usedBytes: z.number(), quotaBytes: z.number(), warning: z.boolean() }),
  items: z.array(documentSummarySchema),
  holds: z.array(holdSchema),
});
export type DocumentsPage = z.infer<typeof documentsPageSchema>;

export const documentHubPageSchema = z.object({
  subjectType: z.enum(DOCUMENT_SUBJECT_TYPES).nullable().optional(),
  subjectId: z.string().nullable().optional(),
  total: z.number().int(),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  usage: z.object({ usedBytes: z.number(), quotaBytes: z.number(), warning: z.boolean() }),
  items: z.array(documentSummarySchema),
  holds: z.array(holdSchema),
});
export type DocumentHubPage = z.infer<typeof documentHubPageSchema>;

const tenantDocumentSchema = z.object({
  id: z.string(),
  category: z.enum(CATEGORIES),
  title: z.string(),
  currentVersion: z.number().int(),
  sizeBytes: z.number(),
  createdAt: z.string(),
  contentDestroyed: z.boolean(),
});

export const myDocumentsPageSchema = z.object({
  items: z.array(z.object({ leaseId: z.string(), document: tenantDocumentSchema })),
  total: z.number().int(),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});
export type MyDocumentsPage = z.infer<typeof myDocumentsPageSchema>;

export function parseDocumentHubQuery(raw: Record<string, string | string[] | undefined>) {
  const value = (key: string) => (Array.isArray(raw[key]) ? raw[key]?.[0] : raw[key]);
  const category = value("category");
  const subjectType = value("subjectType");
  const page = Number(value("page") ?? "1");
  return {
    q: (value("q") ?? "").trim().slice(0, 80),
    category:
      typeof category === "string" && (CATEGORIES as readonly string[]).includes(category)
        ? (category as DocumentHubCategory)
        : undefined,
    subjectType:
      typeof subjectType === "string" && (DOCUMENT_SUBJECT_TYPES as readonly string[]).includes(subjectType)
        ? (subjectType as DocumentSubjectType)
        : undefined,
    createdFrom: parseDate(value("createdFrom")),
    createdTo: parseDate(value("createdTo")),
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

function parseDate(value: string | undefined): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : undefined;
}

export const DOCUMENT_CATEGORIES = CATEGORIES;
export type DocumentHubCategory = DocumentCategory;

export type UploadParse = { ok: true; form: FormData } | { ok: false; reason: "file" | "tooLarge" | "category" };

/** What the upload form posted, turned into the multipart body the BFF expects. */
export function parseUploadForm(subjectType: PanelSubject, subjectId: string, raw: FormData): UploadParse {
  const file = raw.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, reason: "file" };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, reason: "tooLarge" };
  const category = raw.get("category");
  if (typeof category !== "string" || !(CATEGORIES as readonly string[]).includes(category)) {
    return { ok: false, reason: "category" };
  }
  const form = new FormData();
  form.set("file", file);
  form.set("subjectType", subjectType);
  form.set("subjectId", subjectId);
  form.set("category", category);
  const title = raw.get("title");
  if (typeof title === "string" && title.trim() !== "") form.set("title", title.trim().slice(0, 120));
  return { ok: true, form };
}

/** FR-DOC-01: a new version of a document is its file alone; the title, category and place stay the document's. */
export function parseVersionForm(
  raw: FormData,
): { ok: true; form: FormData } | { ok: false; reason: "file" | "tooLarge" } {
  const file = raw.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, reason: "file" };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, reason: "tooLarge" };
  const form = new FormData();
  form.set("file", file);
  return { ok: true, form };
}

/** The legal-hold form: a reason is required. */
export function parseHoldReason(raw: FormData): string | null {
  const reason = raw.get("reason");
  const text = typeof reason === "string" ? reason.trim() : "";
  return text === "" ? null : text.slice(0, 300);
}

/** M2: the types the vault takes, as the browser names them before it sends a file straight to Tisseria Media. */
export const UPLOAD_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;

/** M2: what the browser says about the file before Escalia opens its upload. */
export type DirectUploadDraft = {
  category: string;
  title?: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  /** The file's SHA-256 (hex), measured by the browser: Media's storage refuses other bytes. */
  sha256: string;
};

/** M2: a new version sent straight to Media: the file only, measured by the browser. */
export type DirectVersionDraft = Omit<DirectUploadDraft, "category" | "title">;

const SHA256 = /^[0-9a-f]{64}$/;

/** M2: where the browser sends the file. */
export const directUploadSchema = z.object({
  uploadId: z.string(),
  uploadUrl: z.string().url(),
  method: z.literal("PUT"),
  requiredHeaders: z.record(z.string(), z.string()),
  expiresAt: z.string(),
});

/** M2: where an upload stands. */
export const directUploadStatusSchema = z.object({
  uploadId: z.string(),
  state: z.enum(["OPEN", "CHECKING", "AVAILABLE", "REFUSED", "EXPIRED"]),
  documentId: z.string().nullish(),
});

/** M2: the draft, checked as the upload form checks a file. */
export function parseDirectUpload(draft: DirectUploadDraft): DirectUploadDraft | "file" | "tooLarge" | "category" {
  const refused = fileProblem(draft);
  if (refused) return refused;
  if (!(CATEGORIES as readonly string[]).includes(draft.category)) return "category";
  const title = draft.title?.trim();
  return {
    category: draft.category,
    ...(title ? { title: title.slice(0, 120) } : {}),
    ...fileFacts(draft),
  };
}

/** What the vault refuses in a file before it is sent: no bytes, a type it does not take, too large, no digest. */
function fileProblem(draft: DirectVersionDraft): "file" | "tooLarge" | undefined {
  if (!Number.isSafeInteger(draft.sizeBytes) || draft.sizeBytes <= 0) return "file";
  if (!(UPLOAD_TYPES as readonly string[]).includes(draft.contentType)) return "file";
  if (draft.sizeBytes > MAX_UPLOAD_BYTES) return "tooLarge";
  return SHA256.test(draft.sha256) ? undefined : "file";
}

function fileFacts(draft: DirectVersionDraft): DirectVersionDraft {
  return {
    fileName: draft.fileName.slice(0, 255) || "document",
    contentType: draft.contentType,
    sizeBytes: draft.sizeBytes,
    sha256: draft.sha256,
  };
}

/** M2: a new version's draft, checked as the version form checks a file. */
export function parseDirectVersion(draft: DirectVersionDraft): DirectVersionDraft | "file" | "tooLarge" {
  return fileProblem(draft) ?? fileFacts(draft);
}
