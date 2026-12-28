"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { DirectUploadDraft, DirectVersionDraft, PanelSubject } from "../schemas/documents.schema";
import {
  addDocumentVersion,
  changeSharing,
  confirmDirectUpload,
  type DirectOpen,
  type DirectState,
  type DocumentOutcome,
  directUploadState,
  downloadLink,
  liftHold,
  openDirectUpload,
  openDirectVersionUpload,
  placeHold,
  tenantDownloadLink,
  uploadDocument,
} from "./documents.service";

export type DocumentFormState = DocumentOutcome | undefined;

async function finish(outcome: DocumentOutcome): Promise<DocumentOutcome> {
  if (outcome.status === "done") {
    revalidatePath(appPage("/buildings/[id]"), "page");
    revalidatePath(appPage("/units/[unitId]"), "page");
  }
  return outcome;
}

export async function uploadDocumentAction(
  subjectType: PanelSubject,
  subjectId: string,
  _previous: DocumentFormState,
  form: FormData,
): Promise<DocumentFormState> {
  return finish(await uploadDocument(subjectType, subjectId, form, await getLocale()));
}

/** M2: opens an upload the browser sends straight to Tisseria Media (bytes never pass through here). */
export async function openDirectUploadAction(
  subjectType: PanelSubject,
  subjectId: string,
  draft: DirectUploadDraft,
): Promise<DirectOpen> {
  return openDirectUpload(subjectType, subjectId, draft, await getLocale());
}

/** FR-DOC-01: a new version of a document, through the vault. */
export async function addVersionAction(documentId: string, form: FormData): Promise<DocumentFormState> {
  return finish(await addDocumentVersion(documentId, form, await getLocale()));
}

/** M2: opens a new version the browser sends straight to Tisseria Media. */
export async function openDirectVersionAction(documentId: string, draft: DirectVersionDraft): Promise<DirectOpen> {
  return openDirectVersionUpload(documentId, draft, await getLocale());
}

/** M2: the file has been sent; Media checks it. */
export async function confirmDirectUploadAction(uploadId: string): Promise<DirectState> {
  return refreshed(await confirmDirectUpload(uploadId, await getLocale()));
}

/** M2: where the upload stands; the panel is refreshed once the document exists. */
export async function directUploadStateAction(uploadId: string): Promise<DirectState> {
  return refreshed(await directUploadState(uploadId, await getLocale()));
}

async function refreshed(state: DirectState): Promise<DirectState> {
  if (state.status === "done") await finish({ status: "done" });
  return state;
}

export async function sharingAction(documentId: string, share: boolean): Promise<DocumentOutcome> {
  return finish(await changeSharing(documentId, share, await getLocale()));
}

export async function downloadAction(documentId: string, version?: number): Promise<DocumentOutcome> {
  return downloadLink(documentId, await getLocale(), version);
}

export async function tenantDocumentDownloadAction(leaseId: string, documentId: string): Promise<DocumentOutcome> {
  return tenantDownloadLink(leaseId, documentId, await getLocale());
}

export async function placeHoldAction(
  subjectType: PanelSubject,
  subjectId: string,
  _previous: DocumentFormState,
  form: FormData,
): Promise<DocumentFormState> {
  return finish(await placeHold(subjectType, subjectId, form, await getLocale()));
}

export async function liftHoldAction(holdId: string): Promise<DocumentOutcome> {
  return finish(await liftHold(holdId, await getLocale()));
}
