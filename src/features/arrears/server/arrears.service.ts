import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type ArrearsCase,
  type ArrearsOutcome,
  type ArrearsPreparation,
  type ArrearsSettings,
  arrearsCaseListSchema,
  arrearsPreparationSchema,
  arrearsSettingsSchema,
  draftInstalmentsSchema,
  ID,
  type LeaseReminderSettings,
  leaseReminderSettingsSchema,
  outcomeOf,
  parseLeaseReminderSettings,
  parsePause,
  parseSettings,
  reviewedRentSchema,
} from "../schemas/arrears.schema";

/** The cases not resolved, the most days late first, or one lease's cases; null when the core cannot answer. */
export async function fetchArrearsCases(language: string, leaseId?: string): Promise<ArrearsCase[] | null> {
  if (leaseId !== undefined && !ID.test(leaseId)) return null;
  try {
    return (
      await fetchBffPage("arrears.cases", "/pages/arrears", arrearsCaseListSchema, {
        language,
        query: { leaseId },
      })
    ).items;
  } catch {
    return null;
  }
}

export async function fetchArrearsSettings(language: string): Promise<ArrearsSettings | null> {
  try {
    return await fetchBffPage("arrears.settings", "/pages/arrears-settings", arrearsSettingsSchema, { language });
  } catch {
    return null;
  }
}

/** "Mettre en pause" (BR-3). */
export async function pauseCase(caseId: string, form: FormData, language: string): Promise<ArrearsOutcome> {
  if (!ID.test(caseId)) return { status: "invalid", reason: "id" };
  const parsed = parsePause(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcomeOf(
    await postBffAction("arrears.pause", `/actions/pause-arrears-case/${caseId}`, parsed.body, language),
  );
}

/** "Reprendre" (BR-3). */
export async function resumeCase(caseId: string, language: string): Promise<ArrearsOutcome> {
  if (!ID.test(caseId)) return { status: "invalid", reason: "id" };
  return outcomeOf(await postBffAction("arrears.resume", `/actions/resume-arrears-case/${caseId}`, {}, language));
}

/** BR-1: the threshold under which no case opens; owners only (the core refuses co-owners). */
export async function updateThreshold(form: FormData, language: string): Promise<ArrearsOutcome> {
  const parsed = parseSettings(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcomeOf(await postBffAction("arrears.settings", "/actions/update-arrears-settings", parsed.body, language));
}

export async function fetchLeaseReminderSettings(leaseId: string, language: string): Promise<LeaseReminderSettings> {
  return fetchBffPage(
    "arrears.lease-settings",
    `/pages/lease-reminder-settings/${leaseId}`,
    leaseReminderSettingsSchema,
    { language },
  );
}

export async function updateLeaseReminderSettings(
  leaseId: string,
  form: FormData,
  language: string,
): Promise<ArrearsOutcome> {
  if (!ID.test(leaseId)) return { status: "invalid", reason: "id" };
  const parsed = parseLeaseReminderSettings(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcomeOf(
    await postBffAction("arrears.lease-settings", `/actions/set-lease-reminder-tone/${leaseId}`, parsed.body, language),
  );
}

export async function fetchArrearsToday(language: string): Promise<ArrearsCase[]> {
  return (await fetchBffPage("arrears.today", "/pages/today", arrearsCaseListSchema, { language })).items;
}

export function fetchArrearsPreparation(caseId: string, language: string): Promise<ArrearsPreparation> {
  return fetchBffPage("arrears.preparation", `/pages/arrears-preparation/${caseId}`, arrearsPreparationSchema, {
    language,
  });
}

export async function savePaymentPlanDraft(
  caseId: string,
  instalments: { dueOn: string; amountCents: number }[],
  language: string,
): Promise<ArrearsOutcome> {
  if (!ID.test(caseId)) return { status: "invalid", reason: "id" };
  const parsed = draftInstalmentsSchema.safeParse(instalments);
  if (!parsed.success) return { status: "invalid", reason: "instalments" };
  return outcomeOf(
    await postBffAction(
      "arrears.plan-draft",
      `/actions/save-payment-plan-draft/${caseId}`,
      { instalments: parsed.data },
      language,
    ),
  );
}

export async function saveFormalDemandDraft(
  caseId: string,
  acknowledgeNoReminder: boolean,
  reviewedRent: { dueOn: string; amountCents: number }[],
  language: string,
): Promise<ArrearsOutcome> {
  if (!ID.test(caseId)) return { status: "invalid", reason: "id" };
  const parsed = reviewedRentSchema.safeParse(reviewedRent);
  if (!parsed.success) return { status: "refused", message: undefined };
  return outcomeOf(
    await postBffAction(
      "arrears.demand-draft",
      `/actions/save-formal-demand-draft/${caseId}`,
      { acknowledgeNoReminder, reviewedRent: parsed.data },
      language,
    ),
  );
}
