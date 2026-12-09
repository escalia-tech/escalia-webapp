"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import {
  answerPaymentMethodRequest,
  choosePaymentMethod,
  decidePaymentMethodRequest,
  type MethodOutcome,
  requestPaymentMethod,
  setAcceptedPaymentMethods,
  setPaymentInstructions,
} from "./payment-methods.service";

const TENANT_PAGE = appPage("/tenant/[leaseId]");
const LEASE_PAGE = appPage("/leases/[leaseId]");
const SETTINGS_PAGE = appPage("/settings/organization");

function refresh(outcome: MethodOutcome, page: string): MethodOutcome {
  if (outcome.status === "done") revalidatePath(page, "page");
  return outcome;
}

export async function choosePaymentMethodAction(leaseId: string, form: FormData): Promise<MethodOutcome> {
  return refresh(await choosePaymentMethod(leaseId, form, await getLocale()), TENANT_PAGE);
}

export async function requestPaymentMethodAction(leaseId: string, form: FormData): Promise<MethodOutcome> {
  return refresh(await requestPaymentMethod(leaseId, form, await getLocale()), TENANT_PAGE);
}

export async function answerPaymentMethodRequestAction(
  leaseId: string,
  requestId: string,
  form: FormData,
): Promise<MethodOutcome> {
  return refresh(await answerPaymentMethodRequest(leaseId, requestId, form, await getLocale()), TENANT_PAGE);
}

export async function setAcceptedPaymentMethodsAction(leaseId: string, form: FormData): Promise<MethodOutcome> {
  return refresh(await setAcceptedPaymentMethods(leaseId, form, await getLocale()), LEASE_PAGE);
}

export async function decidePaymentMethodRequestAction(
  leaseId: string,
  requestId: string,
  form: FormData,
): Promise<MethodOutcome> {
  return refresh(await decidePaymentMethodRequest(leaseId, requestId, form, await getLocale()), LEASE_PAGE);
}

export async function setPaymentInstructionsAction(form: FormData): Promise<MethodOutcome> {
  return refresh(await setPaymentInstructions(form, await getLocale()), SETTINGS_PAGE);
}
