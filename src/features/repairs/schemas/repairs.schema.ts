import { z } from "zod";

import type { TenantLease } from "@/features/leases/schemas/leases.schema";
import { checkedInstantOf } from "@/features/showings/schemas/entries.schema";

export const repairCategory = z.enum([
  "PLUMBING",
  "HEATING",
  "ELECTRICAL",
  "APPLIANCES",
  "DOORS_AND_WINDOWS",
  "LOCKS_AND_KEYS",
  "ROOF_AND_LEAKS",
  "MOLD_AND_MOISTURE",
  "PESTS",
  "FIRE_SAFETY",
  "COMMON_AREAS",
  "OTHER",
]);
export const repairUrgency = z.enum(["URGENT", "IMPORTANT", "NORMAL"]);
export type RepairUrgency = z.infer<typeof repairUrgency>;

export function needsEmergencyGuidance(category: string, urgency: string): boolean {
  return urgency === "URGENT" && ["HEATING", "FIRE_SAFETY", "ELECTRICAL"].includes(category);
}

const repairState = z.enum([
  "RECEIVED",
  "ACKNOWLEDGED",
  "SCHEDULED",
  "IN_PROGRESS",
  "DONE",
  "CLOSED",
  "REOPENED",
  "CANCELLED",
  "ON_HOLD",
]);
export const repairId = z.guid();
export const repairLocationSchema = z.object({
  kind: z.enum(["UNIT", "COMMON_AREA"]),
  id: repairId,
  buildingId: repairId,
  label: z.string().min(1),
});
export const repairLocationsSchema = z.object({ items: z.array(repairLocationSchema) });
export type RepairLocation = z.infer<typeof repairLocationSchema>;
const repairSuggestion = z.object({ id: repairId, reference: z.string().regex(/^RP-[0-9]{5,}$/) });
export const repairSuggestionsSchema = z.object({ items: z.array(repairSuggestion).max(1) });
export const repairSuggestionQuery = z.union([
  z.strictObject({ category: repairCategory, unitId: repairId }),
  z.strictObject({ category: repairCategory, commonAreaId: repairId }),
]);
export type RepairSuggestion = z.infer<typeof repairSuggestion>;
const timestamp = z.iso.datetime({ offset: true });
const repairSummary = repairSuggestion.extend({
  locationLabel: z.string(),
  unitId: repairId.nullish(),
  commonAreaId: repairId.nullish(),
  reporterPersonId: repairId,
  category: repairCategory,
  urgency: repairUrgency,
  state: repairState,
  createdAt: timestamp,
  room: z.string().nullish(),
});

export const repairPageSchema = z.object({
  items: z.array(repairSummary),
  page: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(100),
    totalCount: z.number().int().min(0),
  }),
});
const repairMedia = z.object({
  documentId: repairId,
  kind: z.enum(["PHOTO", "VIDEO"]),
  sha256: z.string().regex(/^[0-9a-f]{64}$/i),
  playbackState: z.enum(["NONE", "PENDING", "READY", "FAILED"]).default("NONE"),
  playbackUrl: z.url().nullish(),
  downloadUrl: z.url().nullish(),
});
export const REPAIR_VISITOR_MAX = 200;
const repairVisitor = z.string().trim().min(1).max(REPAIR_VISITOR_MAX);
const repairVisit = z.object({
  window: z.object({ start: timestamp, end: timestamp }),
  who: repairVisitor,
});
const repairEvent = z.object({
  id: repairId,
  type: z.enum(["STATE_CHANGED", "URGENCY_CHANGED", "NOTE_ADDED"]),
  actorType: z.enum(["LANDLORD", "TENANT", "OCCUPANT", "SYSTEM"]),
  createdAt: timestamp,
  fromState: repairState.nullish(),
  toState: repairState.nullish(),
  fromUrgency: repairUrgency.nullish(),
  toUrgency: repairUrgency.nullish(),
  note: z.string().nullish(),
  visit: repairVisit.nullish(),
  expectedDate: z.iso.date().nullish(),
  media: z.array(repairMedia),
});
export const repairDetailSchema = z.object({
  summary: repairSummary,
  threadId: repairId.nullish(),
  description: z.string(),
  entryPermission: z.boolean(),
  availability: z.string().nullish(),
  petNotes: z.string().nullish(),
  accessNotes: z.string().nullish(),
  media: z.array(repairMedia),
  timeline: z.array(repairEvent),
  allowedActions: z.array(z.string()),
});
export type RepairDetail = z.infer<typeof repairDetailSchema>;
export type RepairSummary = z.infer<typeof repairSummary>;
export type RepairView = "tenant" | "landlord";

export const repairActions = {
  ACKNOWLEDGE: { field: "note", required: false },
  SCHEDULE: { field: "note", required: false },
  START: { field: "note", required: false },
  COMPLETE: { field: "note", required: true },
  CONFIRM: { field: null, required: false },
  REOPEN: { field: "reason", required: true },
  CANCEL: { field: "reason", required: true },
  HOLD: { field: "reason", required: true },
  CHANGE_URGENCY: { field: "note", required: true },
} as const;
export type RepairAction = keyof typeof repairActions;

export function supportedActions(allowed: readonly string[], view: RepairView): RepairAction[] {
  return [...new Set(allowed)].filter(
    (action): action is RepairAction =>
      Object.hasOwn(repairActions, action) &&
      (view === "landlord" || (action !== "CHANGE_URGENCY" && action !== "SCHEDULE")),
  );
}

export function parseRepairPage(value: unknown): number {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 && page <= 2_147_483_647 ? page : 1;
}

export const repairPath = (view: RepairView): "/tenant/repairs" | "/maintenance" =>
  view === "tenant" ? "/tenant/repairs" : "/maintenance";

export function repairLeases(leases: TenantLease[]): TenantLease[] {
  const byUnit = new Map<string, TenantLease>();
  for (const lease of leases) {
    if (lease.access !== "ACTIVE" || (lease.role !== "TENANT" && lease.role !== "OCCUPANT")) continue;
    if (lease.status !== "SIGNED" && lease.status !== "ACTIVE" && lease.status !== "RECORDED") continue;
    if (repairId.safeParse(lease.unitId).success && !byUnit.has(lease.unitId)) byUnit.set(lease.unitId, lease);
  }
  return [...byUnit.values()];
}

const optionalText = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();
const intakeSchema = z.object({
  location: z
    .string()
    .regex(/^(UNIT|COMMON_AREA):[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i),
  category: repairCategory,
  urgency: repairUrgency,
  description: z.string().trim().min(10).max(2000),
  entryPermission: z
    .enum(["yes", "no"])
    .optional()
    .transform((value) => value === "yes"),
  room: optionalText,
  availability: optionalText,
  petNotes: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((value) => value || undefined),
  accessNotes: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((value) => value || undefined),
});
export type IntakeField = keyof z.input<typeof intakeSchema> | "media";

/** At most six photos and one video, each a finished upload of the caller (FR-MNT-01 BR-6). */
export const REPAIR_MEDIA_MAX = 7;
const mediaIds = z.array(repairId).max(REPAIR_MEDIA_MAX);

export function parseIntake(form: FormData) {
  const fields = intakeSchema.safeParse(
    Object.fromEntries(Object.keys(intakeSchema.shape).map((key) => [key, form.get(key) ?? undefined])),
  );
  const media = mediaIds.safeParse([...new Set(form.getAll("media"))]);
  if (!fields.success) return fields;
  if (!media.success) return { success: false, error: { issues: [{ path: ["media"] }] } } as const;
  return { success: true, data: { ...fields.data, media: media.data } } as const;
}

export function parseRepairUrgencyChange(form: FormData) {
  const urgency = repairUrgency.safeParse(form.get("urgency"));
  if (!urgency.success) return { ok: false, field: "urgency" } as const;
  const note = z.string().trim().min(1).safeParse(form.get("note"));
  if (!note.success) return { ok: false, field: "note" } as const;
  return { ok: true, body: { urgency: urgency.data, note: note.data } } as const;
}

function repairVisitInstant(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return undefined;
  const [day, time, extra] = value.split("T");
  return day && time && extra === undefined ? checkedInstantOf(day, time) : undefined;
}

export function parseRepairSchedule(form: FormData) {
  const start = repairVisitInstant(form.get("visitStart"));
  if (!start) return { ok: false, field: "visitStart" } as const;
  const end = repairVisitInstant(form.get("visitEnd"));
  if (!end || Date.parse(end) <= Date.parse(start)) return { ok: false, field: "visitEnd" } as const;
  const who = repairVisitor.safeParse(form.get("who"));
  if (!who.success) return { ok: false, field: "who" } as const;
  const note = optionalText.safeParse(form.get("note") ?? undefined);
  if (!note.success) return { ok: false, field: "note" } as const;
  if (form.get("confirmEntryNotice") !== "on") return { ok: false, field: "confirmEntryNotice" } as const;
  return {
    ok: true,
    body: {
      visit: { window: { start, end }, who: who.data },
      ...(note.data ? { note: note.data } : {}),
      confirmEntryNotice: true,
      ...(form.get("confirmTenantPermission") === "on" ? { confirmTenantPermission: true } : {}),
    },
  } as const;
}

export function parseRepairAction(action: Exclude<RepairAction, "CHANGE_URGENCY" | "SCHEDULE">, form: FormData) {
  const { field, required } = repairActions[action];
  const text = field ? form.get(field) : null;
  if (text !== null && typeof text !== "string") return undefined;
  const value = text?.trim();
  if (required && !value) return undefined;
  return field && value ? { [field]: value } : {};
}
