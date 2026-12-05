import "server-only";

import { ID } from "@/features/rent-payments/schemas/rent-payments.schema";
import { isSelfHelpBlocked } from "@/lib/self-help";
import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type Instruction,
  instructionsSchema,
  type LeasePaymentMethods,
  leasePaymentMethodsSchema,
  type MethodProblem,
  parseAccepted,
  parseChoice,
  parseDecision,
  parseInstruction,
  parseRequest,
  type TenantPaymentMethod,
  tenantPaymentMethodSchema,
} from "../schemas/payment-methods.schema";

/** What a form shows after an action. `selfHelp`: the landlord's text mentions a forbidden action (FR-ARR-06). */
export type MethodOutcome =
  | { status: "done" }
  | { status: "invalid"; reason: MethodProblem }
  | { status: "refused"; message: string | undefined; selfHelp?: true };

function outcome(
  result: { ok: true } | { ok: false; code: string | undefined; message: string | undefined },
): MethodOutcome {
  if (result.ok) return { status: "done" };
  return isSelfHelpBlocked(result.code)
    ? { status: "refused", message: result.message, selfHelp: true }
    : { status: "refused", message: result.message };
}

/** A panel of the page: when it cannot be read the rest of the page still shows (null). */
export async function fetchTenantPaymentMethod(leaseId: string, language: string): Promise<TenantPaymentMethod | null> {
  if (!ID.test(leaseId)) return null;
  try {
    return await fetchBffPage(
      "tenant.paymentMethod",
      `/pages/my-rent/${leaseId}/payment-method`,
      tenantPaymentMethodSchema,
      { language },
    );
  } catch {
    return null;
  }
}

export async function fetchLeasePaymentMethods(leaseId: string, language: string): Promise<LeasePaymentMethods | null> {
  if (!ID.test(leaseId)) return null;
  try {
    return await fetchBffPage(
      "lease.paymentMethods",
      `/pages/leases/${leaseId}/payment-methods`,
      leasePaymentMethodsSchema,
      { language },
    );
  } catch {
    return null;
  }
}

export async function fetchPaymentInstructions(language: string): Promise<Instruction[] | null> {
  try {
    return (
      await fetchBffPage("settings.paymentInstructions", "/pages/settings/payment-methods", instructionsSchema, {
        language,
      })
    ).items;
  } catch {
    return null;
  }
}

export async function choosePaymentMethod(leaseId: string, form: FormData, language: string): Promise<MethodOutcome> {
  if (!ID.test(leaseId)) return { status: "invalid", reason: "id" };
  const parsed = parseChoice(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcome(
    await postBffAction(
      "tenant.paymentMethod.choose",
      `/actions/choose-payment-method/${leaseId}`,
      parsed.body,
      language,
    ),
  );
}

export async function requestPaymentMethod(leaseId: string, form: FormData, language: string): Promise<MethodOutcome> {
  if (!ID.test(leaseId)) return { status: "invalid", reason: "id" };
  const parsed = parseRequest(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcome(
    await postBffAction(
      "tenant.paymentMethod.request",
      `/actions/request-payment-method-change/${leaseId}`,
      parsed.body,
      language,
    ),
  );
}

export async function answerPaymentMethodRequest(
  leaseId: string,
  requestId: string,
  form: FormData,
  language: string,
): Promise<MethodOutcome> {
  if (!ID.test(leaseId) || !ID.test(requestId)) return { status: "invalid", reason: "id" };
  const parsed = parseDecision(form, false);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcome(
    await postBffAction(
      "tenant.paymentMethod.answer",
      `/actions/answer-payment-method-request/${leaseId}/${requestId}`,
      { accept: parsed.body.accept },
      language,
    ),
  );
}

export async function setAcceptedPaymentMethods(
  leaseId: string,
  form: FormData,
  language: string,
): Promise<MethodOutcome> {
  if (!ID.test(leaseId)) return { status: "invalid", reason: "id" };
  const parsed = parseAccepted(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcome(
    await postBffAction(
      "lease.paymentMethods.set",
      `/actions/set-accepted-payment-methods/${leaseId}`,
      parsed.body,
      language,
    ),
  );
}

export async function decidePaymentMethodRequest(
  leaseId: string,
  requestId: string,
  form: FormData,
  language: string,
): Promise<MethodOutcome> {
  if (!ID.test(leaseId) || !ID.test(requestId)) return { status: "invalid", reason: "id" };
  const parsed = parseDecision(form, true);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcome(
    await postBffAction(
      "lease.paymentMethods.decide",
      `/actions/decide-payment-method-request/${leaseId}/${requestId}`,
      parsed.body,
      language,
    ),
  );
}

export async function setPaymentInstructions(form: FormData, language: string): Promise<MethodOutcome> {
  const parsed = parseInstruction(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcome(
    await postBffAction("settings.paymentInstructions.set", "/actions/set-payment-instructions", parsed.body, language),
  );
}
