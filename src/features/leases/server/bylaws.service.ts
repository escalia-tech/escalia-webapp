import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type BylawsSaved,
  type BylawsTemplate,
  bylawsListSchema,
  bylawsSavedSchema,
  bylawsTemplateSchema,
  type LeaseAnnex,
  leaseAnnexesSchema,
  parseAnnexForm,
  parseBylawsForm,
  type TenantAnnex,
  tenantAnnexesSchema,
  tenantDocumentListSchema,
} from "../schemas/bylaws.schema";
import { type RefusalKey, refusalKey } from "../schemas/leases.schema";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function fetchBylaws(buildingId: string, language: string) {
  return (
    await fetchBffPage("bylaws.list", `/pages/buildings/${encodeURIComponent(buildingId)}/bylaws`, bylawsListSchema, {
      language,
    })
  ).items;
}

export async function fetchLeaseAnnexes(leaseId: string, language: string) {
  return (
    await fetchBffPage("lease.annexes", `/pages/leases/${encodeURIComponent(leaseId)}/annexes`, leaseAnnexesSchema, {
      language,
    })
  ).items;
}

export async function fetchTenantAnnexes(leaseId: string, language: string) {
  return (
    await fetchBffPage(
      "tenant.annexes",
      `/pages/tenant/leases/${encodeURIComponent(leaseId)}/annexes`,
      tenantAnnexesSchema,
      { language },
    )
  ).items;
}

/** FR-DOC-01 BR-12: the documents of the lease the party may read; the core answers 404 for anything else. */
export async function fetchTenantDocuments(leaseId: string, language: string) {
  return (
    await fetchBffPage(
      "tenant.documents",
      `/pages/tenant/leases/${encodeURIComponent(leaseId)}/documents`,
      tenantDocumentListSchema,
      { language },
    )
  ).items;
}

/** The template of the pack, or nothing where the core does not offer it (a draft hidden in production, BR-13). */
export async function fetchBylawsTemplate(buildingId: string, language: string): Promise<BylawsTemplate | undefined> {
  if (!ID.test(buildingId)) return undefined;
  try {
    return await fetchBffPage(
      "bylaws.template",
      `/pages/buildings/${buildingId}/bylaws/template`,
      bylawsTemplateSchema,
      {
        language,
      },
    );
  } catch {
    return undefined;
  }
}

type Refused = { status: "refused"; reason: RefusalKey | undefined; message: string | undefined };

export type SaveOutcome =
  | { status: "saved"; saved: BylawsSaved | undefined }
  | { status: "invalid"; reason: "id" | "text" | "textEn" | "note" }
  | Refused;

/** The landlord saves a new version; warnings come back with it and never refuse the save (BR-5). */
export async function saveBylaws(buildingId: string, form: FormData, language: string): Promise<SaveOutcome> {
  if (!ID.test(buildingId)) return { status: "invalid", reason: "id" };
  const parsed = parseBylawsForm(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const result = await postBffAction("bylaws.save", `/actions/save-bylaws/${buildingId}`, parsed.body, language);
  if (!result.ok) return { status: "refused", reason: refusalKey(result.code), message: result.message };
  const saved = bylawsSavedSchema.safeParse(result.body);
  return { status: "saved", saved: saved.success ? saved.data : undefined };
}

export type AcknowledgeOutcome =
  | { status: "acknowledged"; items: TenantAnnex[] | undefined }
  | { status: "invalid" }
  | Refused;

/** A party acknowledges receipt of an annex, for themselves (BR-8). */
export async function acknowledgeAnnex(
  leaseId: string,
  annexId: string,
  language: string,
): Promise<AcknowledgeOutcome> {
  if (!ID.test(leaseId) || !ID.test(annexId)) return { status: "invalid" };
  const result = await postBffAction(
    "annex.acknowledge",
    `/actions/acknowledge-annex/${leaseId}/${annexId}`,
    {},
    language,
  );
  if (!result.ok) return { status: "refused", reason: refusalKey(result.code), message: result.message };
  const parsed = tenantAnnexesSchema.safeParse(result.body);
  return { status: "acknowledged", items: parsed.success ? parsed.data.items : undefined };
}

export type AddAnnexOutcome =
  | { status: "added"; items: LeaseAnnex[] | undefined }
  | {
      status: "invalid";
      reason: "id" | "annexFile" | "annexTooLarge" | "annexTitle" | "annexKind" | "annexGuarantor";
    }
  | Refused;

/**
 * FR-LEASE-03 BR-6, AC-5: the PDF goes to the vault under the lease, then becomes an annex. The core refuses the 11th,
 * another lease's document, and any annex after signing.
 */
export async function addAnnex(leaseId: string, form: FormData, language: string): Promise<AddAnnexOutcome> {
  if (!ID.test(leaseId)) return { status: "invalid", reason: "id" };
  const parsed = parseAnnexForm(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const upload = new FormData();
  upload.set("file", parsed.file);
  upload.set("subjectType", "LEASE");
  upload.set("subjectId", leaseId);
  upload.set("category", "LEASE");
  upload.set("title", parsed.title);
  const stored = await postBffAction("annex.upload", "/actions/upload-document", upload, language);
  if (!stored.ok) return { status: "refused", reason: refusalKey(stored.code), message: stored.message };
  const documentId = (stored.body as { document?: { id?: unknown } } | undefined)?.document?.id;
  if (typeof documentId !== "string") return { status: "refused", reason: undefined, message: undefined };
  const result = await postBffAction(
    "annex.add",
    `/actions/add-lease-annex/${leaseId}`,
    {
      documentId,
      title: parsed.title,
      kind: parsed.kind,
      ...(parsed.guarantorPersonId ? { guarantorPersonId: parsed.guarantorPersonId } : {}),
    },
    language,
  );
  if (!result.ok) return { status: "refused", reason: refusalKey(result.code), message: result.message };
  const annexes = leaseAnnexesSchema.safeParse(result.body);
  return { status: "added", items: annexes.success ? annexes.data.items : undefined };
}

export type LinkOutcome = { status: "link"; url: string } | { status: "invalid" } | Refused;

/** A five-minute link to a document of the party's lease (FR-DOC-01 BR-6); 404 for what is not theirs. */
export async function tenantDocumentLink(leaseId: string, documentId: string, language: string): Promise<LinkOutcome> {
  if (!ID.test(leaseId) || !ID.test(documentId)) return { status: "invalid" };
  const result = await postBffAction(
    "tenant.document-link",
    `/actions/tenant-document-download-url/${leaseId}/${documentId}`,
    {},
    language,
  );
  if (!result.ok) return { status: "refused", reason: refusalKey(result.code), message: result.message };
  const url = (result.body as { url?: unknown } | undefined)?.url;
  return typeof url === "string"
    ? { status: "link", url }
    : { status: "refused", reason: undefined, message: undefined };
}
