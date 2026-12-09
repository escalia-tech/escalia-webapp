"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { SplitOutcome } from "../schemas/rent-split.schema";
import { acceptRentSplit, proposeRentSplit } from "./rent-split.service";

const LANDLORD_PAGE = appPage("/leases/[leaseId]");
const TENANT_PAGE = appPage("/tenant/[leaseId]");

export async function proposeRentSplitAction(leaseId: string, tenant: boolean, form: FormData): Promise<SplitOutcome> {
  const outcome = await proposeRentSplit(leaseId, form, await getLocale(), tenant);
  if (outcome.status === "done") revalidatePath(tenant ? TENANT_PAGE : LANDLORD_PAGE, "page");
  return outcome;
}

export async function acceptRentSplitAction(leaseId: string, proposalId: string): Promise<SplitOutcome> {
  const outcome = await acceptRentSplit(leaseId, proposalId, await getLocale());
  if (outcome.status === "done") revalidatePath(TENANT_PAGE, "page");
  return outcome;
}
