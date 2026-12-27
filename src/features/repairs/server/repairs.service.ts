import "server-only";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { getLogger } from "@/lib/observability/logger/logger.server";
import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";
import { failureState } from "@/server/bff-pages/failure";

import {
  type IntakeField,
  parseIntake,
  parseRepairAction,
  parseRepairSchedule,
  parseRepairUrgencyChange,
  type RepairAction,
  type RepairView,
  repairDetailSchema,
  repairId,
  repairLocationsSchema,
  repairPageSchema,
  repairSuggestionQuery,
  repairSuggestionsSchema,
  supportedActions,
} from "../schemas/repairs.schema";

const pagePath = (view: RepairView) => (view === "tenant" ? "/pages/my-repairs" : "/pages/repairs");

export function fetchRepairs(view: RepairView, page: number, language: string, unitId?: string) {
  return fetchBffPage("repairs.list", pagePath(view), repairPageSchema, {
    language,
    query: { page: String(page), pageSize: unitId ? "100" : "20", ...(unitId ? { unitId } : {}) },
  });
}

export function fetchRepairLocations(language: string) {
  return fetchBffPage("repairs.locations", "/pages/my-repair-locations", repairLocationsSchema, { language });
}

export async function findRepairSuggestion(input: unknown, language: string) {
  const query = repairSuggestionQuery.safeParse(input);
  if (!query.success) return null;
  try {
    const { items } = await fetchBffPage(
      "repairs.suggestions",
      "/pages/my-repair-suggestions",
      repairSuggestionsSchema,
      {
        language,
        query: query.data,
      },
    );
    return items[0] ?? null;
  } catch (error) {
    const state = failureState(error);
    if (state === "unavailable" || state === "notConnected") {
      getLogger("repairs").warn("repairs.suggestions.failed", { state });
    }
    return null;
  }
}

export async function fetchRepair(view: RepairView, id: string, language: string) {
  if (!repairId.safeParse(id).success) throw new ApplicationError("resource.not_found", "Not found");
  return fetchBffPage("repairs.detail", `${pagePath(view)}/${id}`, repairDetailSchema, { language });
}

export type RepairFailure = {
  status: "invalid" | "unauthenticated" | "forbidden" | "notFound" | "refused" | "unavailable" | "unconfirmed";
  field?: IntakeField | "reason" | Extract<ReturnType<typeof parseRepairSchedule>, { ok: false }>["field"];
};

async function send(
  operation: string,
  path: `/actions/${string}`,
  body: unknown,
  language: string,
  expectedId?: string,
): Promise<RepairFailure | { status: "done"; id: string }> {
  try {
    const result = await postBffAction(operation, path, body, language);
    if (!result.ok) {
      if (result.status === 403) return { status: "forbidden" };
      if (result.status === 404) return { status: "notFound" };
      return { status: "refused" };
    }
    const parsed = repairDetailSchema.safeParse(result.body);
    if (parsed.success && (!expectedId || parsed.data.summary.id === expectedId)) {
      return { status: "done", id: parsed.data.summary.id };
    }
  } catch (error) {
    if (failureState(error) === "unauthenticated") return { status: "unauthenticated" };
    getLogger("repairs").warn("repairs.mutation.upstream_failed", { operation });
    return { status: "unavailable" };
  }
  getLogger("repairs").warn("repairs.mutation.unexpected_response", { operation });
  return { status: "unconfirmed" };
}

export async function createRepair(form: FormData, language: string) {
  const parsed = parseIntake(form);
  if (!parsed.success) {
    return { status: "invalid", field: parsed.error.issues[0]?.path[0] as IntakeField } satisfies RepairFailure;
  }
  let locations: Awaited<ReturnType<typeof fetchRepairLocations>>;
  try {
    locations = await fetchRepairLocations(language);
  } catch (error) {
    if (failureState(error) === "unauthenticated") return { status: "unauthenticated" } satisfies RepairFailure;
    return { status: "unavailable" } satisfies RepairFailure;
  }
  const location = locations.items.find((option) => `${option.kind}:${option.id}` === parsed.data.location);
  if (!location) return { status: "invalid", field: "location" } satisfies RepairFailure;
  const { location: _location, room, availability, petNotes, accessNotes, media, ...intake } = parsed.data;
  const body = {
    ...(location.kind === "UNIT"
      ? { unitId: location.id, room, availability, entryPermission: intake.entryPermission, petNotes, accessNotes }
      : { commonAreaId: location.id, entryPermission: false }),
    category: intake.category,
    urgency: intake.urgency,
    description: intake.description,
    ...(media.length ? { mediaDocumentIds: media } : {}),
  };
  // Filing is the tenant's screen: the core serves it to a party to the lease only (option A, no roles in the BFF).
  return send("repairs.create", "/actions/create-repair-request?view=tenant", body, language);
}

export async function updateRepair(
  view: RepairView,
  id: string,
  action: RepairAction,
  form: FormData,
  language: string,
) {
  if (!repairId.safeParse(id).success || !supportedActions([action], view).length) {
    return { status: "invalid" } satisfies RepairFailure;
  }
  if (action === "CHANGE_URGENCY") {
    const parsed = parseRepairUrgencyChange(form);
    if (!parsed.ok) return { status: "invalid", field: parsed.field } satisfies RepairFailure;
    return send("repairs.changeUrgency", `/actions/change-repair-urgency/${id}`, parsed.body, language, id);
  }
  if (action === "SCHEDULE") {
    const parsed = parseRepairSchedule(form);
    if (!parsed.ok) return { status: "invalid", field: parsed.field } satisfies RepairFailure;
    return send("repairs.schedule", `/actions/schedule-repair/${id}`, parsed.body, language, id);
  }
  const body = parseRepairAction(action, form);
  if (!body) return { status: "invalid" } satisfies RepairFailure;
  const query = action === "CANCEL" ? `?view=${view}` : "";
  const verb = action.toLowerCase();
  return send(`repairs.${verb}`, `/actions/${verb}-repair/${id}${query}`, body, language, id);
}
