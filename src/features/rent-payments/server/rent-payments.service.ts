import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type DepositEmail,
  type DepositEmailList,
  depositEmailListSchema,
  depositEmailSchema,
  ID,
  type Outcome,
  outcomeOf,
  type PaymentSignal,
  parseCode,
  parseConfirm,
  parseDepositEmail,
  parseDifferent,
  parseReject,
  parseSignal,
  paymentSignalListSchema,
  type TenantPaymentPlanProgress,
  type TenantRent,
  tenantPaymentPlanProgressSchema,
  tenantRentSchema,
} from "../schemas/rent-payments.schema";

const KEY = /^[A-Za-z0-9-]{8,80}$/;

/** The rent card is a panel of the lease: when it cannot be read the rest of the page still shows (null). */
export async function fetchTenantRent(leaseId: string, language: string): Promise<TenantRent | null> {
  if (!ID.test(leaseId)) return null;
  try {
    return await fetchBffPage("tenant.rent", `/pages/my-rent/${leaseId}`, tenantRentSchema, { language });
  } catch {
    return null;
  }
}

/** The signed plan progress is independent from the balance read so either tenant section can fail safely. */
export async function fetchTenantPaymentPlanProgress(
  leaseId: string,
  language: string,
): Promise<TenantPaymentPlanProgress | null> {
  if (!ID.test(leaseId)) return null;
  try {
    return await fetchBffPage(
      "arrears.tenantPaymentPlan",
      `/pages/my-payment-plan/${leaseId}`,
      tenantPaymentPlanProgressSchema,
      { language },
    );
  } catch {
    return null;
  }
}

/** "Paiements à confirmer" sits on top of the payments page; null when the core cannot answer. */
export async function fetchPaymentsToConfirm(language: string): Promise<PaymentSignal[] | null> {
  try {
    return (
      await fetchBffPage("payments.toConfirm", "/pages/payments/to-confirm", paymentSignalListSchema, { language })
    ).items;
  } catch {
    return null;
  }
}

/** The signals already decided, newest first (the core keeps the last 100); null when the core cannot answer. */
export async function fetchDecidedSignals(language: string): Promise<PaymentSignal[] | null> {
  try {
    return (
      await fetchBffPage("payments.decided", "/pages/payments/to-confirm?status=DECIDED", paymentSignalListSchema, {
        language,
      })
    ).items;
  } catch {
    return null;
  }
}

export async function fetchDepositEmail(language: string): Promise<DepositEmail | null> {
  try {
    return await fetchBffPage("settings.depositEmail", "/pages/settings/deposit-email", depositEmailSchema, {
      language,
    });
  } catch {
    return null;
  }
}

/** The organization's deposit email and the buildings that have their own; null when the core cannot answer. */
export async function fetchDepositEmails(language: string): Promise<DepositEmailList | null> {
  try {
    return await fetchBffPage("settings.depositEmails", "/pages/settings/deposit-emails", depositEmailListSchema, {
      language,
    });
  } catch {
    return null;
  }
}

/** BR-10: closes a signal with the payment the landlord already recorded, without posting it again. */
export async function linkSignal(signalId: string, entryId: string, language: string): Promise<Outcome> {
  if (!ID.test(signalId) || !ID.test(entryId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction("payments.link", `/actions/link-payment-signal/${signalId}`, { entryId }, language),
  );
}

/** The building goes back to the organization's address; its tenants are told when that changes where they pay. */
export async function removeBuildingDepositEmail(buildingId: string, language: string): Promise<Outcome> {
  if (!ID.test(buildingId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction(
      "settings.depositEmail.remove",
      `/actions/remove-building-deposit-email/${buildingId}`,
      {},
      language,
    ),
  );
}

function scoped(path: `/actions/${string}`, buildingId: string | undefined): `/actions/${string}` {
  return buildingId ? `${path}?buildingId=${buildingId}` : path;
}

/** "J'ai payé" (BR-4): the same key on a retry signals once. */
export async function signalPayment(leaseId: string, key: string, form: FormData, language: string): Promise<Outcome> {
  if (!ID.test(leaseId) || !KEY.test(key)) return { status: "invalid", reason: "id" };
  const parsed = parseSignal(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcomeOf(
    await postBffAction("tenant.rent.signal", `/actions/signal-payment/${leaseId}`, parsed.body, language, key),
  );
}

/** "Annuler mon signalement" (BR-11). */
export async function cancelSignal(
  leaseId: string,
  signalId: string,
  form: FormData,
  language: string,
): Promise<Outcome> {
  if (!ID.test(leaseId) || !ID.test(signalId)) return { status: "invalid", reason: "id" };
  const reason = form.get("reason");
  const said = typeof reason === "string" && reason.trim() !== "" ? reason.trim().slice(0, 300) : undefined;
  return outcomeOf(
    await postBffAction(
      "tenant.rent.cancel",
      `/actions/cancel-payment-signal/${leaseId}/${signalId}`,
      said ? { reason: said } : {},
      language,
    ),
  );
}

/** "Confirmer" and "Confirmer la sélection" (BR-6): one received date for every row checked. */
export async function confirmSignals(key: string, form: FormData, language: string): Promise<Outcome> {
  if (!KEY.test(key)) return { status: "invalid", reason: "id" };
  const parsed = parseConfirm(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcomeOf(
    await postBffAction("payments.confirm", "/actions/confirm-payment-signals", parsed.body, language, key),
  );
}

/** "Confirmer un autre montant" (BR-6, AC-4). */
export async function confirmDifferent(
  signalId: string,
  key: string,
  form: FormData,
  language: string,
): Promise<Outcome> {
  if (!ID.test(signalId) || !KEY.test(key)) return { status: "invalid", reason: "id" };
  const parsed = parseDifferent(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcomeOf(
    await postBffAction(
      "payments.confirmDifferent",
      `/actions/confirm-payment-signal-different/${signalId}`,
      parsed.body,
      language,
      key,
    ),
  );
}

/** "Rejeter" (BR-8): the tenant is told why. */
export async function rejectSignal(signalId: string, form: FormData, language: string): Promise<Outcome> {
  if (!ID.test(signalId)) return { status: "invalid", reason: "id" };
  const parsed = parseReject(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcomeOf(
    await postBffAction("payments.reject", `/actions/reject-payment-signal/${signalId}`, parsed.body, language),
  );
}

/** BR-2: the address gets a code; it counts once the code is entered. A building may have its own. */
export async function setDepositEmail(form: FormData, language: string, buildingId?: string): Promise<Outcome> {
  if (buildingId !== undefined && !ID.test(buildingId)) return { status: "invalid", reason: "id" };
  const parsed = parseDepositEmail(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcomeOf(
    await postBffAction(
      "settings.depositEmail.set",
      scoped("/actions/set-deposit-email", buildingId),
      parsed.body,
      language,
    ),
  );
}

export async function verifyDepositEmail(form: FormData, language: string, buildingId?: string): Promise<Outcome> {
  if (buildingId !== undefined && !ID.test(buildingId)) return { status: "invalid", reason: "id" };
  const parsed = parseCode(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcomeOf(
    await postBffAction(
      "settings.depositEmail.verify",
      scoped("/actions/verify-deposit-email", buildingId),
      parsed.body,
      language,
    ),
  );
}
