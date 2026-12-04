"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import type { Outcome } from "../schemas/rent-payments.schema";
import {
  cancelSignal,
  confirmDifferent,
  confirmSignals,
  rejectSignal,
  setDepositEmail,
  signalPayment,
  verifyDepositEmail,
} from "./rent-payments.service";

const TENANT_PAGE = "/tenant/[leaseId]";
const PAYMENTS_PAGE = "/payments";
const SETTINGS_PAGE = "/settings/organization";

function refresh(outcome: Outcome, page: string, kind?: "page"): Outcome {
  if (outcome.status === "done") revalidatePath(page, kind);
  return outcome;
}

export async function signalPaymentAction(leaseId: string, key: string, form: FormData): Promise<Outcome> {
  return refresh(await signalPayment(leaseId, key, form, await getLocale()), TENANT_PAGE, "page");
}

export async function cancelSignalAction(leaseId: string, signalId: string, form: FormData): Promise<Outcome> {
  return refresh(await cancelSignal(leaseId, signalId, form, await getLocale()), TENANT_PAGE, "page");
}

export async function confirmSignalsAction(key: string, form: FormData): Promise<Outcome> {
  return refresh(await confirmSignals(key, form, await getLocale()), PAYMENTS_PAGE);
}

export async function confirmDifferentAction(signalId: string, key: string, form: FormData): Promise<Outcome> {
  return refresh(await confirmDifferent(signalId, key, form, await getLocale()), PAYMENTS_PAGE);
}

export async function rejectSignalAction(signalId: string, form: FormData): Promise<Outcome> {
  return refresh(await rejectSignal(signalId, form, await getLocale()), PAYMENTS_PAGE);
}

export async function setDepositEmailAction(form: FormData): Promise<Outcome> {
  return refresh(await setDepositEmail(form, await getLocale()), SETTINGS_PAGE);
}

export async function verifyDepositEmailAction(form: FormData): Promise<Outcome> {
  return refresh(await verifyDepositEmail(form, await getLocale()), SETTINGS_PAGE);
}
