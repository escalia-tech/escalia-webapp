"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { DataExportOutcome } from "../schemas/data-export.schema";
import { requestDataExport } from "./data-export.service";

const PRIVACY_PAGE = appPage("/settings/privacy");

export async function requestDataExportAction(): Promise<DataExportOutcome> {
  const outcome = await requestDataExport(await getLocale());
  if (outcome.status === "done") revalidatePath(PRIVACY_PAGE, "page");
  return outcome;
}
