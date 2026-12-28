import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type DirectUploadDraft,
  type DirectVersionDraft,
  type DocumentHubCategory,
  type DocumentHubPage,
  type DocumentSubjectType,
  type DocumentsPage,
  directUploadSchema,
  directUploadStatusSchema,
  documentHubPageSchema,
  documentsPageSchema,
  type MyDocumentsPage,
  myDocumentsPageSchema,
  type PanelSubject,
  parseDirectUpload,
  parseDirectVersion,
  parseHoldReason,
  parseUploadForm,
  parseVersionForm,
} from "../schemas/documents.schema";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Organization-wide, searchable document inventory for the Documents hub (FR-DOC-01). */
export function fetchDocumentHub(
  filters: {
    q?: string;
    category?: DocumentHubCategory;
    subjectType?: DocumentSubjectType;
    createdFrom?: string;
    createdTo?: string;
    page: number;
  },
  language: string,
): Promise<DocumentHubPage> {
  return fetchBffPage("documents.hub", "/pages/documents", documentHubPageSchema, {
    language,
    query: {
      q: filters.q?.trim() || undefined,
      category: filters.category,
      subjectType: filters.subjectType,
      createdFrom: filters.createdFrom,
      createdTo: filters.createdTo,
      page: String(filters.page),
    },
  });
}

/** Lease-scoped files visible to the signed-in party; the BFF enforces each lease permission. */
export function fetchMyDocuments(
  filters: { q?: string; category?: DocumentHubCategory; createdFrom?: string; createdTo?: string; page: number },
  language: string,
): Promise<MyDocumentsPage> {
  return fetchBffPage("documents.mine", "/pages/my-documents", myDocumentsPageSchema, {
    language,
    query: {
      q: filters.q?.trim() || undefined,
      category: filters.category,
      createdFrom: filters.createdFrom,
      createdTo: filters.createdTo,
      page: String(filters.page),
    },
  });
}

export async function tenantDownloadLink(
  leaseId: string,
  documentId: string,
  language: string,
): Promise<DocumentOutcome> {
  if (!ID.test(leaseId) || !ID.test(documentId)) return { status: "invalid", reason: "id" };
  const result = await relay(
    "documents.tenant-download",
    `/actions/tenant-document-download-url/${leaseId}/${documentId}`,
    {},
    language,
  );
  if (!result.ok) return { status: "refused", message: result.message };
  const url = (result.body as { url?: unknown }).url;
  return typeof url === "string" ? { status: "link", url } : { status: "refused", message: undefined };
}

/** The documents filed under a building or a unit (FR-DOC-01). */
export function fetchDocuments(subjectType: PanelSubject, subjectId: string, language: string): Promise<DocumentsPage> {
  return fetchBffPage("documents.list", "/pages/documents", documentsPageSchema, {
    language,
    query: { subjectType, subjectId },
  });
}

/** Lease and arrears-case files the landlord may explicitly add to an evidence pack. */
export function fetchEvidenceDocuments(
  subjectType: "LEASE" | "ARREARS_CASE",
  subjectId: string,
  language: string,
): Promise<DocumentsPage> {
  if (!ID.test(subjectId)) throw new Error("Invalid document subject id");
  return fetchBffPage("arrears.evidence-pack.documents", "/pages/documents", documentsPageSchema, {
    language,
    query: { subjectType, subjectId },
  });
}

export type DocumentOutcome =
  | { status: "done" }
  | { status: "link"; url: string }
  | { status: "invalid"; reason?: "file" | "tooLarge" | "category" | "reason" | "id" }
  | { status: "refused"; message: string | undefined };

async function relay(operation: string, path: `/actions/${string}`, body: unknown, language: string) {
  const result = await postBffAction(operation, path, body, language);
  return result;
}

export async function uploadDocument(
  subjectType: PanelSubject,
  subjectId: string,
  raw: FormData,
  language: string,
): Promise<DocumentOutcome> {
  if (!ID.test(subjectId)) return { status: "invalid", reason: "id" };
  const parsed = parseUploadForm(subjectType, subjectId, raw);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const result = await relay("documents.upload", "/actions/upload-document", parsed.form, language);
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}

/** M2: the outcome of opening a direct upload; "unavailable" means the usual upload form. */
export type DirectOpen =
  | { status: "opened"; uploadId: string; url: string; headers: Record<string, string> }
  | { status: "unavailable" }
  | { status: "invalid"; reason: "file" | "tooLarge" | "category" | "id" }
  | { status: "refused"; message: string | undefined };

/** M2: where an upload stands, as the form shows it. */
export type DirectState =
  | { status: "checking" }
  | { status: "done" }
  | { status: "refused"; message: string | undefined };

export async function openDirectUpload(
  subjectType: PanelSubject,
  subjectId: string,
  draft: DirectUploadDraft,
  language: string,
): Promise<DirectOpen> {
  if (!ID.test(subjectId)) return { status: "invalid", reason: "id" };
  const parsed = parseDirectUpload(draft);
  if (typeof parsed === "string") return { status: "invalid", reason: parsed };
  return opened(
    await relay(
      "documents.direct-upload.open",
      "/actions/open-document-upload",
      { subjectType, subjectId, ...parsed },
      language,
    ),
  );
}

/** FR-DOC-01: a new version of a document, sent through the vault (the usual form). */
export async function addDocumentVersion(
  documentId: string,
  raw: FormData,
  language: string,
): Promise<DocumentOutcome> {
  if (!ID.test(documentId)) return { status: "invalid", reason: "id" };
  const parsed = parseVersionForm(raw);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const result = await relay(
    "documents.version.add",
    `/actions/add-document-version/${documentId}`,
    parsed.form,
    language,
  );
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}

/** M2: opens a new version the browser sends straight to Tisseria Media; Media's check files it as the next one. */
export async function openDirectVersionUpload(
  documentId: string,
  draft: DirectVersionDraft,
  language: string,
): Promise<DirectOpen> {
  if (!ID.test(documentId)) return { status: "invalid", reason: "id" };
  const parsed = parseDirectVersion(draft);
  if (typeof parsed === "string") return { status: "invalid", reason: parsed };
  return opened(
    await relay(
      "documents.direct-version.open",
      `/actions/open-document-version-upload/${documentId}`,
      parsed,
      language,
    ),
  );
}

function opened(result: Awaited<ReturnType<typeof relay>>): DirectOpen {
  if (!result.ok) {
    return result.code === "documents.direct_upload_unavailable"
      ? { status: "unavailable" }
      : { status: "refused", message: result.message };
  }
  const answer = directUploadSchema.safeParse(result.body);
  return answer.success
    ? {
        status: "opened",
        uploadId: answer.data.uploadId,
        url: answer.data.uploadUrl,
        headers: answer.data.requiredHeaders,
      }
    : { status: "refused", message: undefined };
}

function directState(state: string): DirectState {
  if (state === "AVAILABLE") return { status: "done" };
  if (state === "CHECKING" || state === "OPEN") return { status: "checking" };
  return { status: "refused", message: undefined };
}

export async function confirmDirectUpload(uploadId: string, language: string): Promise<DirectState> {
  if (!ID.test(uploadId)) return { status: "refused", message: undefined };
  const result = await relay(
    "documents.direct-upload.confirm",
    `/actions/confirm-document-upload/${uploadId}`,
    {},
    language,
  );
  if (!result.ok) return { status: "refused", message: result.message };
  const status = directUploadStatusSchema.safeParse(result.body);
  return status.success ? directState(status.data.state) : { status: "refused", message: undefined };
}

export async function directUploadState(uploadId: string, language: string): Promise<DirectState> {
  if (!ID.test(uploadId)) return { status: "refused", message: undefined };
  const status = await fetchBffPage(
    "documents.direct-upload.status",
    `/pages/document-uploads/${uploadId}`,
    directUploadStatusSchema,
    { language },
  );
  return directState(status.state);
}

export async function changeSharing(documentId: string, share: boolean, language: string): Promise<DocumentOutcome> {
  if (!ID.test(documentId)) return { status: "invalid", reason: "id" };
  const path = share ? `/actions/share-document/${documentId}` : `/actions/unshare-document/${documentId}`;
  const result = await relay(
    share ? "documents.share" : "documents.unshare",
    path as `/actions/${string}`,
    {},
    language,
  );
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}

export async function downloadLink(documentId: string, language: string, version?: number): Promise<DocumentOutcome> {
  if (!ID.test(documentId) || (version !== undefined && (!Number.isSafeInteger(version) || version < 1))) {
    return { status: "invalid", reason: "id" };
  }
  const path =
    `/actions/document-download-url/${documentId}${version === undefined ? "" : `?version=${version}`}` as const;
  const result = await relay("documents.download", path, {}, language);
  if (!result.ok) return { status: "refused", message: result.message };
  const url = (result.body as { url?: unknown }).url;
  return typeof url === "string" ? { status: "link", url } : { status: "refused", message: undefined };
}

export async function placeHold(
  subjectType: PanelSubject,
  subjectId: string,
  raw: FormData,
  language: string,
): Promise<DocumentOutcome> {
  const reason = parseHoldReason(raw);
  if (!ID.test(subjectId) || reason === null) return { status: "invalid", reason: reason === null ? "reason" : "id" };
  const result = await relay(
    "documents.place-hold",
    "/actions/place-legal-hold",
    { subjectType, subjectId, reason },
    language,
  );
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}

export async function liftHold(holdId: string, language: string): Promise<DocumentOutcome> {
  if (!ID.test(holdId)) return { status: "invalid", reason: "id" };
  const result = await relay("documents.lift-hold", `/actions/lift-legal-hold/${holdId}`, {}, language);
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}
