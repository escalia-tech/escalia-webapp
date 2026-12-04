import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type ArrearsCase,
  type ArrearsOutcome,
  type ArrearsSettings,
  arrearsCaseListSchema,
  arrearsSettingsSchema,
  ID,
  outcomeOf,
  parsePause,
  parseThreshold,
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
  const parsed = parseThreshold(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcomeOf(await postBffAction("arrears.settings", "/actions/update-arrears-settings", parsed.body, language));
}
