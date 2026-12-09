"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { ApplicationDraft, ApplicationOutcome, ConsentPurpose } from "../schemas/applications.schema";
import {
  addDocument,
  addNote,
  attachRecord,
  type DetailOutcome,
  decide,
  declineRemaining,
  type FileOutcome,
  fetchApplication,
  grantConsent,
  openApplication,
  prepareLease,
  releaseHold,
  removeDocument,
  requestWaitlist,
  saveApplication,
  saveRetentionDays,
  setHold,
  startApplication,
  submitApplication,
  withdrawApplication,
  withdrawConsent,
} from "./applications.service";

/** The listing tab of a unit, where the applications section lives. */
const UNIT_PAGE = appPage("/units/[unitId]");

function refresh<T extends ApplicationOutcome>(outcome: T): T {
  if (outcome.status === "done") revalidatePath(UNIT_PAGE, "page");
  return outcome;
}

export async function startApplicationAction(slug: string, form: FormData): Promise<ApplicationOutcome> {
  return startApplication(slug, form, await getLocale());
}

export async function openApplicationAction(applicationId: string, token: string): Promise<FileOutcome> {
  return openApplication(applicationId, token, await getLocale());
}

export async function saveApplicationAction(applicationId: string, draft: ApplicationDraft): Promise<FileOutcome> {
  return saveApplication(applicationId, draft, await getLocale());
}

export async function addDocumentAction(applicationId: string, form: FormData): Promise<FileOutcome> {
  return addDocument(applicationId, form, await getLocale());
}

export async function removeDocumentAction(applicationId: string, documentId: string): Promise<FileOutcome> {
  return removeDocument(applicationId, documentId, await getLocale());
}

export async function attachRecordAction(applicationId: string, form: FormData): Promise<FileOutcome> {
  return attachRecord(applicationId, form, await getLocale());
}

export async function submitApplicationAction(applicationId: string): Promise<FileOutcome> {
  return submitApplication(applicationId, await getLocale());
}

export async function withdrawApplicationAction(applicationId: string): Promise<FileOutcome> {
  return withdrawApplication(applicationId, await getLocale());
}

export async function grantConsentAction(
  applicationId: string,
  purpose: ConsentPurpose,
  textId: string,
): Promise<FileOutcome> {
  return grantConsent(applicationId, purpose, textId, await getLocale());
}

export async function withdrawConsentAction(applicationId: string, purpose: ConsentPurpose): Promise<FileOutcome> {
  return withdrawConsent(applicationId, purpose, await getLocale());
}

/** The first read of a sent application puts it under review (FR-APP-02 section 7). */
export async function loadApplicationAction(applicationId: string): Promise<DetailOutcome> {
  const detail = await fetchApplication(applicationId, await getLocale());
  return detail ? { status: "done", detail } : { status: "refused", message: undefined };
}

export async function decideAction(applicationId: string, form: FormData): Promise<DetailOutcome> {
  return refresh(await decide(applicationId, form, await getLocale()));
}

export async function addNoteAction(applicationId: string, form: FormData): Promise<DetailOutcome> {
  return addNote(applicationId, form, await getLocale());
}

export async function setHoldAction(applicationId: string, form: FormData): Promise<DetailOutcome> {
  return refresh(await setHold(applicationId, form, await getLocale()));
}

export async function releaseHoldAction(applicationId: string): Promise<DetailOutcome> {
  return refresh(await releaseHold(applicationId, await getLocale()));
}

export async function requestWaitlistAction(applicationId: string): Promise<DetailOutcome> {
  return refresh(await requestWaitlist(applicationId, await getLocale()));
}

export async function declineRemainingAction(listingId: string): Promise<ApplicationOutcome> {
  return refresh(await declineRemaining(listingId, await getLocale()));
}

export async function prepareLeaseAction(applicationId: string): Promise<ApplicationOutcome & { leaseId?: string }> {
  return refresh(await prepareLease(applicationId, await getLocale()));
}

export async function saveRetentionDaysAction(form: FormData): Promise<ApplicationOutcome> {
  return refresh(await saveRetentionDays(form, await getLocale()));
}
