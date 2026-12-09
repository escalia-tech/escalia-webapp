import { z } from "zod";

import { checkedInstantOf } from "@/features/showings/schemas/entries.schema";

export const EQUIPMENT_TYPES = [
  "FURNACE",
  "HEAT_PUMP",
  "BOILER",
  "WATER_HEATER",
  "ROOF",
  "GUTTERS",
  "CHIMNEY",
  "SMOKE_ALARM",
  "CO_ALARM",
  "SPRINKLERS",
  "EXTINGUISHER",
  "ELEVATOR",
  "OTHER",
] as const;
export const RECURRENCE_KINDS = ["EVERY_MONTHS", "YEARLY_IN_MONTH", "ONCE"] as const;
export const SCOPES = ["BUILDING", "ALL_UNITS", "UNITS", "COMMON_AREA"] as const;
export const STATES = ["PLANNED", "SCHEDULED", "DONE", "SKIPPED"] as const;

const day = z.iso.date();

export const recurrenceSchema = z.object({
  kind: z.enum(RECURRENCE_KINDS),
  intervalMonths: z.number().int().nullish(),
  month: z.number().int().nullish(),
});
export type Recurrence = z.infer<typeof recurrenceSchema>;

/** `Equipment` of the core (FR-MNT-06 BR-1, BR-7). */
export const equipmentSchema = z.object({
  id: z.string(),
  buildingId: z.string(),
  unitId: z.string().nullish(),
  unitLabel: z.string().nullish(),
  commonAreaId: z.string().nullish(),
  commonAreaLabel: z.string().nullish(),
  type: z.enum(EQUIPMENT_TYPES),
  brand: z.string().nullish(),
  model: z.string().nullish(),
  installedOn: day.nullish(),
  expectedLifeYears: z.number().nullish(),
  notes: z.string().nullish(),
  documentIds: z.array(z.string()),
  endOfLifeYear: z.number().nullish(),
  endOfLifeSoon: z.boolean(),
});
export type Equipment = z.infer<typeof equipmentSchema>;

export const taskSchema = z.object({
  id: z.string(),
  buildingId: z.string(),
  templateCode: z.string().nullish(),
  title: z.string().nullish(),
  equipmentId: z.string().nullish(),
  recurrence: recurrenceSchema,
  requiresUnitEntry: z.boolean(),
  affectsServices: z.boolean(),
  scope: z.enum(SCOPES),
  unitIds: z.array(z.string()),
  commonAreaId: z.string().nullish(),
  nextDueOn: day.nullish(),
  fromDoneDate: z.boolean(),
  active: z.boolean(),
});
export type Task = z.infer<typeof taskSchema>;

export const occurrenceSchema = z.object({
  id: z.string(),
  taskId: z.string(),
  dueOn: day,
  state: z.enum(STATES),
  overdue: z.boolean(),
  doneOn: day.nullish(),
  doneBy: z.string().nullish(),
  note: z.string().nullish(),
  documentIds: z.array(z.string()),
  noticeIds: z.array(z.string()),
});
export type Occurrence = z.infer<typeof occurrenceSchema>;

export const templateSchema = z.object({
  code: z.string(),
  equipmentType: z.enum(EQUIPMENT_TYPES).nullish(),
  recurrence: recurrenceSchema,
  requiresUnitEntry: z.boolean(),
  affectsServices: z.boolean(),
  scope: z.enum(SCOPES),
  condition: z.enum(["FUEL_APPLIANCE", "WOOD_OR_OIL"]).nullish(),
  suggestedFirstDueOn: day,
  added: z.boolean(),
});
export type Template = z.infer<typeof templateSchema>;

/** `BuildingMaintenance` of the core, relayed by the BFF as it is. */
export const buildingMaintenanceSchema = z.object({
  buildingId: z.string(),
  today: day,
  equipment: z.array(equipmentSchema),
  tasks: z.array(taskSchema),
  open: z.array(occurrenceSchema),
  history: z.array(occurrenceSchema),
  templates: z.array(templateSchema),
});
export type BuildingMaintenance = z.infer<typeof buildingMaintenanceSchema>;

/** `MaintenanceCalendar` of the core: every open occurrence, overdue first then by due date. */
export const calendarSchema = z.object({
  today: day,
  items: z.array(
    z.object({
      occurrence: occurrenceSchema,
      buildingId: z.string(),
      buildingName: z.string(),
      templateCode: z.string().nullish(),
      title: z.string().nullish(),
      requiresUnitEntry: z.boolean().nullish(),
    }),
  ),
});
export type MaintenanceCalendar = z.infer<typeof calendarSchema>;

export const scheduledSchema = z.object({
  occurrence: occurrenceSchema,
  noticesSent: z.number(),
  buildingNoticeSuggested: z.boolean(),
});
export type Scheduled = z.infer<typeof scheduledSchema>;

export type InvalidReason =
  | "id"
  | "templates"
  | "date"
  | "title"
  | "interval"
  | "month"
  | "type"
  | "installedOn"
  | "life"
  | "doneOn"
  | "visit"
  | "who";

type Parsed<T> = { ok: true; body: T } | { ok: false; reason: InvalidReason };

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function optional(form: FormData, name: string, max: number): string | undefined {
  const value = text(form, name).slice(0, max);
  return value === "" ? undefined : value;
}

function whole(raw: string, min: number, max: number): number | undefined {
  if (!/^\d+$/.test(raw)) return undefined;
  const value = Number(raw);
  return value >= min && value <= max ? value : undefined;
}

/** The ticked templates of the recommended set, each with its first due date (FR-MNT-06 AC-1). */
export function parseRecommended(form: FormData): Parsed<{ items: { templateCode: string; firstDueOn: string }[] }> {
  const codes = form.getAll("template").filter((value): value is string => typeof value === "string");
  if (codes.length === 0) return { ok: false, reason: "templates" };
  const items = [];
  for (const code of codes) {
    const firstDueOn = text(form, `firstDueOn.${code}`);
    if (!day.safeParse(firstDueOn).success) return { ok: false, reason: "date" };
    items.push({ templateCode: code, firstDueOn });
  }
  return { ok: true, body: { items } };
}

/** A task the landlord writes: title, recurrence, first due date and whether it enters the units. */
export function parseCustomTask(form: FormData): Parsed<{ items: object[] }> {
  const title = optional(form, "title", 160);
  if (!title) return { ok: false, reason: "title" };
  const firstDueOn = text(form, "firstDueOn");
  if (!day.safeParse(firstDueOn).success) return { ok: false, reason: "date" };
  const kind = z.enum(RECURRENCE_KINDS).safeParse(text(form, "kind"));
  if (!kind.success) return { ok: false, reason: "interval" };
  const recurrence: Recurrence = { kind: kind.data };
  if (kind.data === "EVERY_MONTHS") {
    const interval = whole(text(form, "intervalMonths"), 1, 240);
    if (interval === undefined) return { ok: false, reason: "interval" };
    recurrence.intervalMonths = interval;
  }
  if (kind.data === "YEARLY_IN_MONTH") recurrence.month = Number(firstDueOn.slice(5, 7));
  const requiresUnitEntry = form.get("requiresUnitEntry") === "on";
  return {
    ok: true,
    body: {
      items: [
        {
          title,
          recurrence,
          firstDueOn,
          requiresUnitEntry,
          affectsServices: form.get("affectsServices") === "on",
          scope: requiresUnitEntry ? "ALL_UNITS" : "BUILDING",
        },
      ],
    },
  };
}

/** An equipment of the building or one of its units (BR-1). */
export function parseEquipment(form: FormData, today: string): Parsed<Record<string, unknown>> {
  const type = z.enum(EQUIPMENT_TYPES).safeParse(text(form, "type"));
  if (!type.success) return { ok: false, reason: "type" };
  const installed = text(form, "installedOn");
  if (installed !== "" && (!day.safeParse(installed).success || installed > today)) {
    return { ok: false, reason: "installedOn" };
  }
  const lifeRaw = text(form, "expectedLifeYears");
  const life = lifeRaw === "" ? undefined : whole(lifeRaw, 1, 100);
  if (lifeRaw !== "" && life === undefined) return { ok: false, reason: "life" };
  const unitId = optional(form, "unitId", 36);
  return {
    ok: true,
    body: {
      type: type.data,
      ...(unitId ? { unitId } : {}),
      ...(optional(form, "brand", 120) ? { brand: optional(form, "brand", 120) } : {}),
      ...(optional(form, "model", 120) ? { model: optional(form, "model", 120) } : {}),
      ...(installed ? { installedOn: installed } : {}),
      ...(life ? { expectedLifeYears: life } : {}),
      ...(optional(form, "notes", 1000) ? { notes: optional(form, "notes", 1000) } : {}),
    },
  };
}

/** "Marquer comme fait" (BR-5): the day it was done, by whom, and a note. */
export function parseCompletion(form: FormData, today: string): Parsed<Record<string, unknown>> {
  const doneOn = text(form, "doneOn");
  if (!day.safeParse(doneOn).success || doneOn > today) return { ok: false, reason: "doneOn" };
  const doneBy = optional(form, "doneBy", 120);
  const note = optional(form, "note", 1000);
  return { ok: true, body: { doneOn, ...(doneBy ? { doneBy } : {}), ...(note ? { note } : {}) } };
}

/** "Planifier" (BR-6): one visit window, in Montreal time, and who comes in. */
export function parseVisit(form: FormData): Parsed<Record<string, unknown>> {
  const date = text(form, "date");
  const start = checkedInstantOf(date, text(form, "start"));
  const end = checkedInstantOf(date, text(form, "end"));
  if (!start || !end || Date.parse(end) <= Date.parse(start)) return { ok: false, reason: "visit" };
  const who = optional(form, "who", 120);
  if (!who) return { ok: false, reason: "who" };
  return {
    ok: true,
    body: { windows: [{ start, end }], who, landlordPresent: form.get("landlordPresent") === "on" },
  };
}

/** Months between today and a day, grouping the calendar by month ("2027-10"). */
export function monthOf(isoDay: string): string {
  return isoDay.slice(0, 7);
}
