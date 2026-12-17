import { z } from "zod";

import { findingSchema } from "./leases.schema";

export const ANNEX_KINDS = ["BYLAWS", "GUARANTEE", "OTHER"] as const;
export const BYLAWS_MAX = 20000;
export const NOTE_MAX = 300;

/** One saved version of the by-laws of a building (`BylawsVersion` of the core). */
export const bylawsVersionSchema = z.object({
  version: z.number().int(),
  text: z.string(),
  textEn: z.string().nullish(),
  changeNote: z.string(),
  createdAt: z.string(),
  active: z.boolean(),
  attachedToLeases: z.boolean(),
  templateVersion: z.string().nullish(),
});
export type BylawsVersion = z.infer<typeof bylawsVersionSchema>;

/** The by-law template of the jurisdiction pack (`BylawsTemplate` of the core, FR-LEASE-03 BR-10). */
export const bylawsTemplateSchema = z.object({
  version: z.string(),
  status: z.enum(["DRAFT", "APPROVED"]),
  effectiveFrom: z.string(),
  text: z.string(),
  textEn: z.string(),
  preliminary: z.boolean(),
});
export type BylawsTemplate = z.infer<typeof bylawsTemplateSchema>;

const PLACEHOLDER = /\{[a-z][a-z0-9_]*\}/g;

/** The placeholders in braces left in the texts, each once, in the order they first appear (BR-12). */
export function placeholdersOf(...texts: string[]): string[] {
  return [...new Set(texts.flatMap((text) => text.match(PLACEHOLDER) ?? []))];
}

export const bylawsListSchema = z.object({ items: z.array(bylawsVersionSchema) });
export const bylawsSavedSchema = z.object({ version: bylawsVersionSchema, findings: z.array(findingSchema) });
export type BylawsSaved = z.infer<typeof bylawsSavedSchema>;

/** What the landlord sees of an annex (`LeaseAnnex` of the core). */
export const leaseAnnexSchema = z.object({
  id: z.string(),
  kind: z.enum(ANNEX_KINDS),
  title: z.string(),
  bylawsVersion: z.number().int().nullish(),
  versionDate: z.string().nullish(),
  acknowledgedBy: z.array(z.string()),
  documentId: z.string().nullish(),
  guarantorPersonId: z.string().nullish(),
});
export const leaseAnnexesSchema = z.object({ items: z.array(leaseAnnexSchema) });
export type LeaseAnnex = z.infer<typeof leaseAnnexSchema>;

/** What a party sees of an annex (`TenantAnnex` of the core). */
export const tenantAnnexSchema = z.object({
  id: z.string(),
  kind: z.enum(ANNEX_KINDS),
  title: z.string(),
  text: z.string().nullish(),
  textEn: z.string().nullish(),
  bylawsVersion: z.number().int().nullish(),
  acknowledged: z.boolean(),
  acknowledgedAt: z.string().nullish(),
  canAcknowledge: z.boolean(),
  documentId: z.string().nullish(),
});

/** FR-LEASE-03 BR-6: an annex the landlord adds is one PDF of at most 10 MB, with a title. */
export const MAX_ANNEX_BYTES = 10 * 1024 * 1024;

export type AnnexParse =
  | { ok: true; file: File; title: string; kind: "GUARANTEE" | "OTHER"; guarantorPersonId?: string }
  | { ok: false; reason: "annexFile" | "annexTooLarge" | "annexTitle" | "annexKind" | "annexGuarantor" };

export function parseAnnexForm(raw: FormData): AnnexParse {
  const file = raw.get("file");
  if (!(file instanceof File) || file.size === 0 || (file.type !== "" && file.type !== "application/pdf")) {
    return { ok: false, reason: "annexFile" };
  }
  if (file.size > MAX_ANNEX_BYTES) return { ok: false, reason: "annexTooLarge" };
  const title = raw.get("title");
  const text = typeof title === "string" ? title.trim() : "";
  if (text === "" || text.length > 120) return { ok: false, reason: "annexTitle" };
  const rawKind = raw.get("kind");
  const kind = rawKind === null || rawKind === "" ? "OTHER" : rawKind;
  if (kind !== "OTHER" && kind !== "GUARANTEE") return { ok: false, reason: "annexKind" };
  if (kind === "GUARANTEE") {
    const rawPersonId = raw.get("guarantorPersonId");
    if (
      typeof rawPersonId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawPersonId)
    ) {
      return { ok: false, reason: "annexGuarantor" };
    }
    return { ok: true, file, title: text, kind, guarantorPersonId: rawPersonId.toLowerCase() };
  }
  if (raw.get("guarantorPersonId")) return { ok: false, reason: "annexGuarantor" };
  return { ok: true, file, title: text, kind };
}

/** What a party sees of a document of their lease (`TenantDocument` of the core, FR-DOC-01 BR-12). */
export const tenantDocumentSchema = z.object({
  id: z.string(),
  category: z.string(),
  title: z.string(),
  currentVersion: z.number().int(),
  sizeBytes: z.number(),
  createdAt: z.string(),
  contentDestroyed: z.boolean(),
});
export const tenantDocumentListSchema = z.object({ items: z.array(tenantDocumentSchema) });
export type TenantDocument = z.infer<typeof tenantDocumentSchema>;
export const tenantAnnexesSchema = z.object({ items: z.array(tenantAnnexSchema) });
export type TenantAnnex = z.infer<typeof tenantAnnexSchema>;

export type BylawsBody = { text: string; changeNote: string; textEn?: string; templateVersion?: string };
export type BylawsParse = { ok: true; body: BylawsBody } | { ok: false; reason: "text" | "textEn" | "note" };

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** The by-laws form as the body the core expects: the French text is required, the translation is not. */
export function parseBylawsForm(form: FormData): BylawsParse {
  const text = field(form, "text");
  const textEn = field(form, "textEn");
  const changeNote = field(form, "changeNote");
  if (text === "" || text.length > BYLAWS_MAX) return { ok: false, reason: "text" };
  if (textEn.length > BYLAWS_MAX) return { ok: false, reason: "textEn" };
  if (changeNote.length > NOTE_MAX) return { ok: false, reason: "note" };
  const templateVersion = field(form, "templateVersion").slice(0, 40);
  return {
    ok: true,
    body: {
      text,
      changeNote,
      ...(textEn === "" ? {} : { textEn }),
      ...(templateVersion === "" ? {} : { templateVersion }),
    },
  };
}

/** FR-LEASE-03 AC-3: the by-laws this party still has to acknowledge before signing. */
export function bylawsUnacknowledged(items: TenantAnnex[] | undefined): boolean {
  return (items ?? []).some((annex) => annex.kind === "BYLAWS" && annex.canAcknowledge && !annex.acknowledged);
}
