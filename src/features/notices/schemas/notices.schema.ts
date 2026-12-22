import { z } from "zod";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const NOTICE_TYPES = [
  "SERVICE_INTERRUPTION",
  "WORKS",
  "COMMON_AREA",
  "PEST_TREATMENT",
  "SAFETY",
  "GENERAL",
] as const;
export type NoticeType = (typeof NOTICE_TYPES)[number];

export const TITLE_MAX = 100;
export const BODY_MAX = 3000;
export const INSTRUCTIONS_MAX = 500;

const correctionSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  instructions: z.string().nullish(),
  createdAt: z.string(),
});

const noticeSchema = z.object({
  id: z.string(),
  buildingId: z.string(),
  type: z.enum(NOTICE_TYPES),
  urgent: z.boolean(),
  title: z.string(),
  body: z.string(),
  instructions: z.string().nullish(),
  periodStart: z.string().nullish(),
  periodEnd: z.string().nullish(),
  status: z.enum(["SCHEDULED", "PUBLISHED", "CANCELLED"]),
  publishAt: z.string().nullish(),
  publishedAt: z.string().nullish(),
  pinned: z.boolean(),
  corrections: z.array(correctionSchema),
  recipientCount: z.number(),
  readCount: z.number(),
});
export type BuildingNotice = z.infer<typeof noticeSchema>;

/** `NoticeList` of the core (FR-COM-03): the notices of a building for its landlord. */
export const noticeListSchema = z.object({ items: z.array(noticeSchema) });

const tenantNoticeSchema = z.object({
  id: z.string(),
  type: z.enum(NOTICE_TYPES),
  urgent: z.boolean(),
  title: z.string(),
  body: z.string(),
  instructions: z.string().nullish(),
  periodStart: z.string().nullish(),
  periodEnd: z.string().nullish(),
  pinned: z.boolean(),
  publishedAt: z.string(),
  cancelled: z.boolean(),
  corrections: z.array(correctionSchema),
  opened: z.boolean(),
  entryNoticeId: z.string().nullish(),
});
export type TenantNotice = z.infer<typeof tenantNoticeSchema>;

/** `TenantNoticeList` of the core: what the tenant of a building was told. */
export const tenantNoticeListSchema = z.object({ items: z.array(tenantNoticeSchema) });

export type NoticeProblem = "title" | "body" | "type" | "period" | "id";

export type NoticeOutcome =
  | { status: "done" }
  | { status: "invalid"; reason: NoticeProblem }
  | { status: "refused"; message: string | undefined; selfHelp?: true };

export type DraftParse<T> = { ok: true; body: T } | { ok: false; reason: NoticeProblem };

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function optional(form: FormData, name: string, max: number): string | null | undefined {
  const value = text(form, name);
  if (value.length === 0) return null;
  return value.length > max ? undefined : value;
}

function instant(form: FormData, name: string): string | null | undefined {
  const value = text(form, name);
  if (value.length === 0) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

export type NoticeBody = {
  type: NoticeType;
  urgent: boolean;
  pinned: boolean;
  title: string;
  body: string;
  instructions: string | null;
  titleEn: string | null;
  bodyEn: string | null;
  instructionsEn: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  publishAt: string | null;
  unitIds: string[];
  entryRequired: boolean;
};

/** Reads the publish form: a type, a title of 1 to 100 and a text of 1 to 3,000 characters (FR-COM-03 BR-1). */
export function parseNotice(form: FormData): DraftParse<NoticeBody> {
  const type = NOTICE_TYPES.find((one) => one === form.get("type"));
  if (!type) return { ok: false, reason: "type" };
  const title = text(form, "title");
  if (title.length === 0 || title.length > TITLE_MAX) return { ok: false, reason: "title" };
  const body = text(form, "body");
  if (body.length === 0 || body.length > BODY_MAX) return { ok: false, reason: "body" };
  const instructions = optional(form, "instructions", INSTRUCTIONS_MAX);
  const titleEn = optional(form, "titleEn", TITLE_MAX);
  const bodyEn = optional(form, "bodyEn", BODY_MAX);
  const instructionsEn = optional(form, "instructionsEn", INSTRUCTIONS_MAX);
  if (instructions === undefined || instructionsEn === undefined) return { ok: false, reason: "body" };
  if (titleEn === undefined) return { ok: false, reason: "title" };
  if (bodyEn === undefined) return { ok: false, reason: "body" };
  const periodStart = instant(form, "periodStart");
  const periodEnd = instant(form, "periodEnd");
  const publishAt = instant(form, "publishAt");
  if (periodStart === undefined || periodEnd === undefined || publishAt === undefined) {
    return { ok: false, reason: "period" };
  }
  const entryRequired =
    form.get("entryRequired") === "on" ||
    ((type === "PEST_TREATMENT" || type === "SAFETY") && periodStart !== null && periodEnd !== null);
  if (entryRequired && (periodStart === null || periodEnd === null)) return { ok: false, reason: "period" };
  return {
    ok: true,
    body: {
      type,
      urgent: form.get("urgent") === "on",
      pinned: form.get("pinned") === "on",
      title,
      body,
      instructions,
      titleEn,
      bodyEn,
      instructionsEn,
      periodStart,
      periodEnd,
      publishAt,
      unitIds: [],
      entryRequired,
    },
  };
}

/** Reads the correction form: the same title and text, fixed (FR-COM-03). */
export function parseCorrection(
  form: FormData,
): DraftParse<{ title: string; body: string; instructions: string | null }> {
  const title = text(form, "title");
  if (title.length === 0 || title.length > TITLE_MAX) return { ok: false, reason: "title" };
  const body = text(form, "body");
  if (body.length === 0 || body.length > BODY_MAX) return { ok: false, reason: "body" };
  const instructions = optional(form, "instructions", INSTRUCTIONS_MAX);
  if (instructions === undefined) return { ok: false, reason: "body" };
  return { ok: true, body: { title, body, instructions } };
}

export function isId(value: string): boolean {
  return ID.test(value);
}

/** The translation key (under `notices.problems`) of what went wrong, or undefined when nothing did. */
export function noticeProblem(outcome: NoticeOutcome): string | undefined {
  if (outcome.status === "done") return undefined;
  if (outcome.status === "invalid") return outcome.reason;
  return outcome.selfHelp ? "selfHelp" : "refused";
}
