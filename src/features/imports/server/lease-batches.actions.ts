"use server";

import { getLocale } from "next-intl/server";

import { type OpenOutcome, openLeaseBatch, type SendOutcome, sendLeaseFile } from "./lease-batches.service";

export async function openLeaseBatchAction(): Promise<OpenOutcome> {
  return openLeaseBatch(await getLocale());
}

/** One file of the drop zone; the page sends them one after the other to show a line of progress each. */
export async function sendLeaseFileAction(batchId: string, form: FormData): Promise<SendOutcome> {
  return sendLeaseFile(batchId, form, await getLocale());
}
