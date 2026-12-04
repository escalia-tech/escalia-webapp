"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import type { Outcome, PaymentSignal } from "../schemas/rent-payments.schema";
import {
  cancelSignal,
  confirmDifferent,
  confirmSignals,
  fetchDecidedSignals,
  linkSignal,
  rejectSignal,
  removeBuildingDepositEmail,
  setDepositEmail,
  signalPayment,
  verifyDepositEmail,
} from "./rent-payments.service";

const TENANT_PAGE = "/tenant/[leaseId]";
const PAYMENTS_PAGE = "/payments";
const SETTINGS_PAGE = "/settings/organization";
const BUILDING_PAGE = "/buildings/[id]";

/** The deposit email shows in the organization settings and on a building: both are refreshed. */
function refreshDeposit(outcome: Outcome): Outcome {
  if (outcome.status === "done") revalidatePath(BUILDING_PAGE, "page");
  return refresh(outcome, SETTINGS_PAGE);
}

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

export async function linkSignalAction(signalId: string, entryId: string): Promise<Outcome> {
  return refresh(await linkSignal(signalId, entryId, await getLocale()), PAYMENTS_PAGE);
}

/** The history of decided signals, read when the landlord opens it. */
export async function decidedSignalsAction(): Promise<PaymentSignal[] | null> {
  return fetchDecidedSignals(await getLocale());
}

export async function setDepositEmailAction(form: FormData, buildingId?: string): Promise<Outcome> {
  return refreshDeposit(await setDepositEmail(form, await getLocale(), buildingId));
}

export async function verifyDepositEmailAction(form: FormData, buildingId?: string): Promise<Outcome> {
  return refreshDeposit(await verifyDepositEmail(form, await getLocale(), buildingId));
}

export async function removeBuildingDepositEmailAction(buildingId: string): Promise<Outcome> {
  return refreshDeposit(await removeBuildingDepositEmail(buildingId, await getLocale()));
}
