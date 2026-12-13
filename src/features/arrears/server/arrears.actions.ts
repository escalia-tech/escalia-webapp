"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { ArrearsOutcome, EvidencePackInput, NoticeText, SavedDraft } from "../schemas/arrears.schema";
import type { EvidencePackOutcome } from "./arrears.service";
import {
  emailArrearsDemand,
  evidencePackDownload,
  fetchEvidencePack,
  openArrearsDemand,
  pauseCase,
  recordEscalationDelivery,
  requestEscalationSigning,
  requestEvidencePack,
  resumeCase,
  saveFormalDemandDraft,
  savePaymentPlanDraft,
  updateLeaseReminderSettings,
  updateThreshold,
} from "./arrears.service";

const PAYMENTS_PAGE = appPage("/payments");
const LEASE_PAGE = appPage("/leases/[leaseId]");

function refresh(outcome: ArrearsOutcome): ArrearsOutcome {
  if (outcome.status === "done") {
    revalidatePath(PAYMENTS_PAGE, "page");
    revalidatePath(appPage("/dashboard"), "page");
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
  if (outcome.status === "done") revalidatePath(appPage("/payments/arrears/[caseId]"), "page");
  return outcome;
}

export async function saveFormalDemandDraftAction(
  caseId: string,
  acknowledgeNoReminder: boolean,
  reviewedRent: { dueOn: string; amountCents: number }[],
  text: NoticeText,
): Promise<ArrearsOutcome> {
  const outcome = await saveFormalDemandDraft(caseId, acknowledgeNoReminder, reviewedRent, text, await getLocale());
  if (outcome.status === "done") revalidatePath(appPage("/payments/arrears/[caseId]"), "page");
  return outcome;
}

export async function requestEscalationSigningAction(
  caseId: string,
  kind: "plan" | "demand",
  draft: SavedDraft,
  form: FormData,
): Promise<ArrearsOutcome> {
  return refresh(await requestEscalationSigning(caseId, kind, draft, form, await getLocale()));
}

export async function recordEscalationDeliveryAction(caseId: string, form: FormData): Promise<ArrearsOutcome> {
  return refresh(await recordEscalationDelivery(caseId, form, await getLocale()));
}

export async function emailArrearsDemandAction(caseId: string, form: FormData): Promise<ArrearsOutcome> {
  return refresh(await emailArrearsDemand(caseId, form, await getLocale()));
}

export async function openArrearsDemandAction(
  leaseId: string,
  caseId: string,
  confirmReceipt: boolean,
): Promise<string | null> {
  return openArrearsDemand(leaseId, caseId, confirmReceipt, await getLocale());
}

export async function requestEvidencePackAction(
  caseId: string,
  input: EvidencePackInput,
): Promise<EvidencePackOutcome> {
  const outcome = await requestEvidencePack(caseId, input, await getLocale());
  if (outcome.status === "done") revalidatePath(appPage("/payments/arrears/[caseId]"), "page");
  return outcome;
}

export async function evidencePackStatusAction(caseId: string, requestId: string) {
  try {
    return await fetchEvidencePack(caseId, requestId, await getLocale());
  } catch {
    return null;
  }
}

export async function evidencePackDownloadAction(documentId: string) {
  return evidencePackDownload(documentId, await getLocale());
}
