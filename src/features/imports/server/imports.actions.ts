"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import { type ImportOutcome, runImport, saveImportMapping, type UploadOutcome, uploadImport } from "./imports.service";

export type ImportState = ImportOutcome | undefined;

/** The upload form posts here; a file that was read opens on its own page. */
export async function uploadImportAction(_previous: UploadOutcome | undefined, form: FormData): Promise<UploadOutcome> {
  return uploadImport(form, await getLocale());
}

export async function saveMappingAction(jobId: string, _previous: ImportState, form: FormData): Promise<ImportOutcome> {
  const outcome = await saveImportMapping(jobId, form, await getLocale());
  if (outcome.status === "done") revalidatePath(appPage("/imports/[jobId]"), "page");
  return outcome;
}

export async function runImportAction(jobId: string, _previous: ImportState): Promise<ImportOutcome> {
  const outcome = await runImport(jobId, await getLocale());
  if (outcome.status === "done") revalidatePath(appPage("/imports/[jobId]"), "page");
  return outcome;
}
