"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import type { ArrearsOutcome } from "../schemas/arrears.schema";
import {
  pauseCase,
  resumeCase,
  saveFormalDemandDraft,
  savePaymentPlanDraft,
  updateLeaseReminderSettings,
  updateThreshold,
} from "./arrears.service";

const PAYMENTS_PAGE = "/payments";
const LEASE_PAGE = "/leases/[leaseId]";

function refresh(outcome: ArrearsOutcome): ArrearsOutcome {
  if (outcome.status === "done") {
    revalidatePath(PAYMENTS_PAGE);
    revalidatePath("/dashboard");
    revalidatePath(LEASE_PAGE, "page");
  }
  return outcome;
}

export async function pauseArrearsCaseAction(caseId: string, form: FormData): Promise<ArrearsOutcome> {
  return refresh(await pauseCase(caseId, form, await getLocale()));
}

export async function resumeArrearsCaseAction(caseId: string): Promise<ArrearsOutcome> {
  return refresh(await resumeCase(caseId, await getLocale()));
}

export async function updateArrearsThresholdAction(form: FormData): Promise<ArrearsOutcome> {
  return refresh(await updateThreshold(form, await getLocale()));
}

export async function updateLeaseReminderSettingsAction(leaseId: string, form: FormData): Promise<ArrearsOutcome> {
  return refresh(await updateLeaseReminderSettings(leaseId, form, await getLocale()));
}

export async function savePaymentPlanDraftAction(
  caseId: string,
  instalments: { dueOn: string; amountCents: number }[],
): Promise<ArrearsOutcome> {
  const outcome = await savePaymentPlanDraft(caseId, instalments, await getLocale());
  if (outcome.status === "done") revalidatePath("/payments/arrears/[caseId]", "page");
  return outcome;
}

export async function saveFormalDemandDraftAction(
  caseId: string,
  acknowledgeNoReminder: boolean,
  reviewedRent: { dueOn: string; amountCents: number }[],
): Promise<ArrearsOutcome> {
  const outcome = await saveFormalDemandDraft(caseId, acknowledgeNoReminder, reviewedRent, await getLocale());
  if (outcome.status === "done") revalidatePath("/payments/arrears/[caseId]", "page");
  return outcome;
}
