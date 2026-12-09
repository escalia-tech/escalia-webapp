"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { RentChangeOutcome } from "../schemas/schedule.schema";
import { previewRentChange, recordRentChange } from "./schedule.service";

export async function previewRentChangeAction(leaseId: string, form: FormData): Promise<RentChangeOutcome> {
  return previewRentChange(leaseId, form, await getLocale());
}

export async function recordRentChangeAction(leaseId: string, key: string, form: FormData): Promise<RentChangeOutcome> {
  const outcome = await recordRentChange(leaseId, key, form, await getLocale());
  if (outcome.status === "done") revalidatePath(appPage("/leases/[leaseId]"), "page");
  return outcome;
}
