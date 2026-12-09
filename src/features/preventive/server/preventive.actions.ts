"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import {
  addCustomTask,
  addEquipment,
  addRecommended,
  completeOccurrence,
  type PreventiveOutcome,
  scheduleOccurrence,
  skipOccurrence,
} from "./preventive.service";

export type PreventiveFormState = PreventiveOutcome | undefined;

function refreshed(outcome: PreventiveOutcome): PreventiveOutcome {
  if (outcome.status === "saved") {
    revalidatePath(appPage("/buildings/[id]"), "page");
    revalidatePath(appPage("/maintenance"), "page");
  }
  return outcome;
}

export async function addRecommendedAction(buildingId: string, _previous: PreventiveFormState, form: FormData) {
  return refreshed(await addRecommended(buildingId, form, await getLocale()));
}

export async function addCustomTaskAction(buildingId: string, _previous: PreventiveFormState, form: FormData) {
  return refreshed(await addCustomTask(buildingId, form, await getLocale()));
}

export async function addEquipmentAction(
  buildingId: string,
  today: string,
  _previous: PreventiveFormState,
  form: FormData,
) {
  return refreshed(await addEquipment(buildingId, today, form, await getLocale()));
}

export async function completeOccurrenceAction(
  occurrenceId: string,
  today: string,
  _previous: PreventiveFormState,
  form: FormData,
) {
  return refreshed(await completeOccurrence(occurrenceId, today, form, await getLocale()));
}

export async function skipOccurrenceAction(occurrenceId: string, _previous: PreventiveFormState, _form: FormData) {
  return refreshed(await skipOccurrence(occurrenceId, await getLocale()));
}

export async function scheduleOccurrenceAction(occurrenceId: string, _previous: PreventiveFormState, form: FormData) {
  return refreshed(await scheduleOccurrence(occurrenceId, form, await getLocale()));
}
