"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import { addEntry, type LedgerOutcome, postPayment, reverseEntry } from "./ledger.service";
import { openPaymentAttempt, preparePaymentAttempt } from "./payment-attempt";

async function changed(outcome: LedgerOutcome): Promise<LedgerOutcome> {
  if (outcome.status === "done") revalidatePath(appPage("/leases/[leaseId]"), "page");
  return outcome;
}

export async function preparePaymentAttemptAction(leaseId: string, form: FormData) {
  return preparePaymentAttempt(leaseId, form);
}

export async function recordPaymentAction(leaseId: string, token: string): Promise<LedgerOutcome> {
  const attempt = await openPaymentAttempt(leaseId, token);
  if (!attempt) return { status: "session" };
  return changed(await postPayment(leaseId, attempt.key, attempt.body, await getLocale()));
}

export async function addEntryAction(leaseId: string, key: string, form: FormData): Promise<LedgerOutcome> {
  return changed(await addEntry(leaseId, key, form, await getLocale()));
}

export async function reverseEntryAction(
  leaseId: string,
  entryId: string,
  key: string,
  form: FormData,
): Promise<LedgerOutcome> {
  return changed(await reverseEntry(leaseId, entryId, key, form, await getLocale()));
}
