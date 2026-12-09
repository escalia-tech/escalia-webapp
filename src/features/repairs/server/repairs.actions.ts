"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { redirect } from "@/i18n/navigation";
import { isAppLocale, routing } from "@/i18n/routing";
import { appPage } from "@/server/routes";

import { type RepairAction, type RepairView, repairPath } from "../schemas/repairs.schema";
import { createRepair, findRepairSuggestion, type RepairFailure, updateRepair } from "./repairs.service";

export type RepairFormState = RepairFailure | { status: "idle" | "done" };

export async function findRepairSuggestionAction(input: unknown) {
  return findRepairSuggestion(input, await getLocale());
}

export async function createRepairAction(_previous: RepairFormState, form: FormData): Promise<RepairFormState> {
  const language = await getLocale();
  const result = await createRepair(form, language);
  if (result.status !== "done") return result;
  revalidatePath(appPage("/tenant/repairs"), "page");
  redirect({
    href: `/tenant/repairs/${result.id}`,
    locale: isAppLocale(language) ? language : routing.defaultLocale,
  });
  return { status: "done" };
}

export async function updateRepairAction(
  view: RepairView,
  id: string,
  action: RepairAction,
  _previous: RepairFormState,
  form: FormData,
): Promise<RepairFormState> {
  const result = await updateRepair(view, id, action, form, await getLocale());
  if (result.status !== "done") return result;
  revalidatePath(appPage(`${repairPath(view)}/[id]`), "page");
  revalidatePath(appPage(repairPath(view)), "page");
  return { status: "done" };
}
