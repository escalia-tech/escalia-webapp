"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { LetterOutcome } from "../schemas/lease-letters.schema";
import { sendLetter } from "./lease-letters.service";

export async function sendLetterAction(leaseId: string, form: FormData): Promise<LetterOutcome> {
  const outcome = await sendLetter(leaseId, form, await getLocale());
  if (outcome.status === "done") revalidatePath(appPage("/leases/[leaseId]"), "page");
  return outcome;
}
