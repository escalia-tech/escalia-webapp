"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { MoveOutOutcome } from "../schemas/move-out.schema";
import { confirmKeys, recordCreditRefund, recordKeys, setForwarding } from "./move-out.service";

function refresh(outcome: MoveOutOutcome, page: string): MoveOutOutcome {
  if (outcome.status === "done") revalidatePath(page, "page");
  return outcome;
}

export async function setForwardingAction(leaseId: string, form: FormData): Promise<MoveOutOutcome> {
  return refresh(await setForwarding(leaseId, form, await getLocale()), appPage("/tenant/[leaseId]"));
}

export async function confirmKeysAction(leaseId: string): Promise<MoveOutOutcome> {
  return refresh(await confirmKeys(leaseId, await getLocale()), appPage("/tenant/[leaseId]"));
}

export async function recordKeysAction(leaseId: string, form: FormData): Promise<MoveOutOutcome> {
  return refresh(await recordKeys(leaseId, form, await getLocale()), appPage("/leases/[leaseId]"));
}

export async function recordCreditRefundAction(leaseId: string, key: string, form: FormData): Promise<MoveOutOutcome> {
  return refresh(await recordCreditRefund(leaseId, key, form, await getLocale()), appPage("/leases/[leaseId]"));
}
