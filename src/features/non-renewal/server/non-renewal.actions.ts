"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { NonRenewalOutcome } from "../schemas/non-renewal.schema";
import { giveNonRenewalNotice } from "./non-renewal.service";

export async function giveNonRenewalNoticeAction(leaseId: string): Promise<NonRenewalOutcome> {
  const outcome = await giveNonRenewalNotice(leaseId, await getLocale());
  if (outcome.status === "done") revalidatePath(appPage("/tenant/[leaseId]"), "page");
  return outcome;
}
