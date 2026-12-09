import "server-only";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type BuildingMaintenance,
  buildingMaintenanceSchema,
  calendarSchema,
  type InvalidReason,
  type MaintenanceCalendar,
  parseCompletion,
  parseCustomTask,
  parseEquipment,
  parseRecommended,
  parseVisit,
  scheduledSchema,
} from "../schemas/preventive.schema";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A building's equipment, tasks and occurrences (FR-MNT-06). The core owns the recurrence and the plan. */
export function fetchBuildingMaintenance(buildingId: string, language: string): Promise<BuildingMaintenance> {
  if (!ID.test(buildingId)) throw new ApplicationError("resource.not_found", "Building not found");
  return fetchBffPage("preventive.building", `/pages/buildings/${buildingId}/maintenance`, buildingMaintenanceSchema, {
    language,
  });
}

/** Every open occurrence of the organization, overdue first (BR-4). */
export function fetchMaintenanceCalendar(language: string): Promise<MaintenanceCalendar> {
  return fetchBffPage("preventive.calendar", "/pages/maintenance-calendar", calendarSchema, { language });
}

export type PreventiveOutcome =
  | { status: "saved"; noticesSent?: number; buildingNoticeSuggested?: boolean; nextDueOn?: string | null }
  | { status: "invalid"; reason: InvalidReason }
  | { status: "refused"; message: string | undefined };

type Parsed = { ok: true; body: unknown } | { ok: false; reason: InvalidReason };

async function send(
  operation: string,
  path: `/actions/${string}`,
  parsed: Parsed,
  language: string,
): Promise<PreventiveOutcome> {
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const result = await postBffAction(operation, path, parsed.body, language);
  return result.ok ? { status: "saved" } : { status: "refused", message: result.message };
}

function checked(id: string, today: string): boolean {
  return ID.test(id) && DAY.test(today);
}

export function addRecommended(buildingId: string, form: FormData, language: string): Promise<PreventiveOutcome> {
  if (!ID.test(buildingId)) return Promise.resolve({ status: "invalid", reason: "id" });
  return send(
    "preventive.recommended",
    `/actions/add-maintenance-tasks/${buildingId}`,
    parseRecommended(form),
    language,
  );
}

export function addCustomTask(buildingId: string, form: FormData, language: string): Promise<PreventiveOutcome> {
  if (!ID.test(buildingId)) return Promise.resolve({ status: "invalid", reason: "id" });
  return send("preventive.task", `/actions/add-maintenance-tasks/${buildingId}`, parseCustomTask(form), language);
}

export function addEquipment(
  buildingId: string,
  today: string,
  form: FormData,
  language: string,
): Promise<PreventiveOutcome> {
  if (!checked(buildingId, today)) return Promise.resolve({ status: "invalid", reason: "id" });
  return send("preventive.equipment", `/actions/add-equipment/${buildingId}`, parseEquipment(form, today), language);
}

/** "Marquer comme fait": the outcome says the next due date the core computed (BR-5). */
export async function completeOccurrence(
  occurrenceId: string,
  today: string,
  form: FormData,
  language: string,
): Promise<PreventiveOutcome> {
  if (!checked(occurrenceId, today)) return { status: "invalid", reason: "id" };
  const parsed = parseCompletion(form, today);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const result = await postBffAction(
    "preventive.complete",
    `/actions/complete-task-occurrence/${occurrenceId}`,
    parsed.body,
    language,
  );
  if (!result.ok) return { status: "refused", message: result.message };
  const next = (result.body as { nextDueOn?: unknown } | null)?.nextDueOn;
  return { status: "saved", nextDueOn: typeof next === "string" ? next : null };
}

export function skipOccurrence(occurrenceId: string, language: string): Promise<PreventiveOutcome> {
  if (!ID.test(occurrenceId)) return Promise.resolve({ status: "invalid", reason: "id" });
  return send("preventive.skip", `/actions/skip-task-occurrence/${occurrenceId}`, { ok: true, body: {} }, language);
}

/** "Planifier" (BR-6): the outcome says how many entry notices went out and whether to tell the building. */
export async function scheduleOccurrence(
  occurrenceId: string,
  form: FormData,
  language: string,
): Promise<PreventiveOutcome> {
  if (!ID.test(occurrenceId)) return { status: "invalid", reason: "id" };
  const parsed = parseVisit(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const result = await postBffAction(
    "preventive.schedule",
    `/actions/schedule-task-occurrence/${occurrenceId}`,
    parsed.body,
    language,
  );
  if (!result.ok) return { status: "refused", message: result.message };
  const scheduled = scheduledSchema.safeParse(result.body);
  return scheduled.success
    ? {
        status: "saved",
        noticesSent: scheduled.data.noticesSent,
        buildingNoticeSuggested: scheduled.data.buildingNoticeSuggested,
      }
    : { status: "saved" };
}
