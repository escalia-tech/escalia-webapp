"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { ReceiptOutcome } from "../schemas/receipts.schema";
import { generateStatements, resendReceipt } from "./receipts.service";

export async function resendReceiptAction(leaseId: string, receiptId: string): Promise<ReceiptOutcome> {
  return resendReceipt(leaseId, receiptId, await getLocale());
}

export async function generateStatementsAction(leaseId: string, form: FormData): Promise<ReceiptOutcome> {
  const outcome = await generateStatements(leaseId, form, new Date().getFullYear(), await getLocale());
  if (outcome.status === "done") revalidatePath(appPage("/leases/[leaseId]"), "page");
  return outcome;
}
