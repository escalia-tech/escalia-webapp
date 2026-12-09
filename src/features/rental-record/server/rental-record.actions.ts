"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { NoteOutcome } from "../schemas/rental-record.schema";
import { annotateMonth } from "./rental-record.service";

const RECORD_PAGE = appPage("/tenant/record");

export async function annotateMonthAction(leaseId: string, month: string, note: string): Promise<NoteOutcome> {
  const outcome = await annotateMonth(leaseId, month, note, await getLocale());
  if (outcome.status === "done") revalidatePath(RECORD_PAGE, "page");
  return outcome;
}
