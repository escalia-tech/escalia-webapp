import { z } from "zod";

import type { TenantLease } from "@/features/leases/schemas/leases.schema";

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
  return urgency === "URGENT" && (category === "FIRE_SAFETY" || category === "ELECTRICAL");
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
const timestamp = z.iso.datetime({ offset: true });
const repairSummary = z.object({
  id: repairId,
  reference: z.string().regex(/^RP-[0-9]{5,}$/),
  locationLabel: z.string(),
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
  expectedDate: z.iso.date().nullish(),
  media: z.array(repairMedia),
});
export const repairDetailSchema = z.object({
  summary: repairSummary,
  description: z.string(),
  entryPermission: z.boolean(),
  availability: z.string().nullish(),
  media: z.array(repairMedia),
  timeline: z.array(repairEvent),
  allowedActions: z.array(z.string()),
});
export type RepairDetail = z.infer<typeof repairDetailSchema>;
export type RepairSummary = z.infer<typeof repairSummary>;
export type RepairView = "tenant" | "landlord";

export const repairActions = {
  ACKNOWLEDGE: { field: "note", required: false },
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
      Object.hasOwn(repairActions, action) && (action !== "CHANGE_URGENCY" || view === "landlord"),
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
  unitId: repairId,
  category: repairCategory,
  urgency: repairUrgency,
  description: z.string().trim().min(10).max(2000),
  entryPermission: z.enum(["yes", "no"]).transform((value) => value === "yes"),
  room: optionalText,
  availability: optionalText,
});
export type IntakeField = keyof z.input<typeof intakeSchema>;

export function parseIntake(form: FormData) {
  return intakeSchema.safeParse(
    Object.fromEntries(Object.keys(intakeSchema.shape).map((key) => [key, form.get(key) ?? undefined])),
  );
}

export function parseRepairUrgencyChange(form: FormData) {
  const urgency = repairUrgency.safeParse(form.get("urgency"));
  if (!urgency.success) return { ok: false, field: "urgency" } as const;
  const note = z.string().trim().min(1).safeParse(form.get("note"));
  if (!note.success) return { ok: false, field: "note" } as const;
  return { ok: true, body: { urgency: urgency.data, note: note.data } } as const;
}

export function parseRepairAction(action: Exclude<RepairAction, "CHANGE_URGENCY">, form: FormData) {
  const { field, required } = repairActions[action];
  const text = field ? form.get(field) : null;
  if (text !== null && typeof text !== "string") return undefined;
  const value = text?.trim();
  if (required && !value) return undefined;
  return field && value ? { [field]: value } : {};
}
