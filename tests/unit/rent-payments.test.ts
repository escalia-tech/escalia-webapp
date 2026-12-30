import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  depositEmailListSchema,
  depositEmailSchema,
  outcomeOf,
  parseCode,
  parseConfirm,
  parseDepositEmail,
  parseDifferent,
  parseReject,
  parseSignal,
  paymentSignalSchema,
  tenantPaymentPlanProgressSchema,
  tenantRentSchema,
  toCents,
} from "@/features/rent-payments/schemas/rent-payments.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
vi.mock("@/server/config/env", () => ({ getServerEnv: () => ({ bffBaseUrl: "http://bff.test" }) }));

const LEASE = "0197a000-0000-7000-8000-000000000001";
const SIGNAL = "0197a000-0000-7000-8000-000000000002";
const OTHER = "0197a000-0000-7000-8000-000000000003";
const KEY = "0197a000-0000-7000-8000-000000000004";
const CAD = (amountCents: number) => ({ amountCents, currency: "CAD" });
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const pathOf = (fetcher: ReturnType<typeof answer>, call = 0) =>
  (fetcher.mock.calls[call] as unknown as [URL])[0].pathname;
const bodyOf = (fetcher: ReturnType<typeof answer>, call = 0) =>
  JSON.parse(String((fetcher.mock.calls[call] as unknown as [URL, RequestInit])[1].body));

function form(values: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    for (const one of Array.isArray(value) ? value : [value]) data.append(name, one);
  }
  return data;
}

const signal = {
  id: SIGNAL,
  leaseId: LEASE,
  personId: OTHER,
  tenantName: "Alex Roy",
  unitLabel: "3, 12 rue Test",
  amount: CAD(155000),
  sentOn: "2027-01-05",
  method: "INTERAC",
  interacConfirmation: "…ABCD",
  state: "PENDING",
  createdAt: "2027-01-05T15:00:00Z",
  ageDays: 2,
};
const rent = {
  leaseId: LEASE,
  balanceStatus: "AVAILABLE",
  balance: CAD(155000),
  pending: CAD(0),
  balanceAfterConfirmation: CAD(155000),
  suggestedAmount: CAD(155000),
  overdue: CAD(0),
  monthlyRent: CAD(155000),
  nextRent: { amount: CAD(155000), dueOn: "2027-02-01" },
  openCharges: [{ entryId: OTHER, label: "Loyer janvier", effectiveOn: "2027-01-01", open: CAD(155000) }],
  instructions: { methods: ["INTERAC"], defaultMethod: "INTERAC", autodepositDeclared: true },
  signals: [signal],
};
const goodSignal = { amount: "1 550,00", sentOn: "2027-01-05", method: "INTERAC" };

describe("what a person types about a rent payment (FR-TEN-02)", () => {
  it("reads amounts in dollars, French or English, within what the core accepts", () => {
    expect(toCents("1 550,00")).toBe(155000);
    expect(toCents("1550.5")).toBe(155050);
    expect(toCents("$ 12")).toBe(1200);
    expect(toCents("0")).toBeUndefined();
    expect(toCents("100000.01")).toBeUndefined();
    expect(toCents("12,345")).toBeUndefined();
    expect(toCents("abc")).toBeUndefined();
    expect(toCents(undefined)).toBeUndefined();
  });

  it("reads 'J'ai payé' and says which field is wrong", () => {
    expect(parseSignal(form(goodSignal))).toEqual({
      ok: true,
      body: { amountCents: 155000, sentOn: "2027-01-05", method: "INTERAC" },
    });
    expect(
      parseSignal(
        form({
          ...goodSignal,
          interacConfirmation: " ca1b2c3d ",
          designatedEntryId: OTHER,
          note: "Janvier",
          confirmed: "true",
        }),
      ),
    ).toEqual({
      ok: true,
      body: {
        amountCents: 155000,
        sentOn: "2027-01-05",
        method: "INTERAC",
        interacConfirmation: "CA1B2C3D",
        designatedEntryId: OTHER,
        note: "Janvier",
        confirmed: true,
      },
    });
    expect(parseSignal(form({ ...goodSignal, amount: "x" }))).toEqual({ ok: false, reason: "amount" });
    expect(parseSignal(form({ ...goodSignal, sentOn: "5 janvier" }))).toEqual({ ok: false, reason: "day" });
    expect(parseSignal(form({ ...goodSignal, method: "BITCOIN" }))).toEqual({ ok: false, reason: "method" });
    expect(parseSignal(form({ ...goodSignal, interacConfirmation: "12" }))).toEqual({ ok: false, reason: "interac" });
    expect(parseSignal(form({ ...goodSignal, designatedEntryId: "nope" }))).toEqual({ ok: false, reason: "id" });
    expect(parseSignal(form({ ...goodSignal, note: "x".repeat(301) }))).toEqual({ ok: false, reason: "note" });
    expect(parseSignal(form({ ...goodSignal, note: "   " }))).toMatchObject({ ok: true });
  });

  it("reads a confirmation of one or many rows", () => {
    expect(parseConfirm(form({ signalId: [SIGNAL, OTHER], receivedOn: "2027-01-06" }))).toEqual({
      ok: true,
      body: { signalIds: [SIGNAL, OTHER], receivedOn: "2027-01-06" },
    });
    expect(parseConfirm(form({ receivedOn: "2027-01-06" }))).toEqual({ ok: false, reason: "selection" });
    expect(parseConfirm(form({ signalId: "nope", receivedOn: "2027-01-06" }))).toEqual({
      ok: false,
      reason: "selection",
    });
    expect(parseConfirm(form({ signalId: Array(51).fill(SIGNAL), receivedOn: "2027-01-06" }))).toEqual({
      ok: false,
      reason: "selection",
    });
    expect(parseConfirm(form({ signalId: SIGNAL }))).toEqual({ ok: false, reason: "day" });
  });

  it("reads another amount, which needs a reason", () => {
    const good = { amount: "1500", receivedOn: "2027-01-06", note: "Il manque 50 $" };
    expect(parseDifferent(form(good))).toEqual({
      ok: true,
      body: { amountCents: 150000, receivedOn: "2027-01-06", note: "Il manque 50 $" },
    });
    expect(parseDifferent(form({ ...good, amount: "" }))).toEqual({ ok: false, reason: "amount" });
    expect(parseDifferent(form({ ...good, receivedOn: "" }))).toEqual({ ok: false, reason: "day" });
    expect(parseDifferent(form({ ...good, note: "" }))).toEqual({ ok: false, reason: "note" });
    expect(parseDifferent(form({ ...good, note: "x".repeat(301) }))).toEqual({ ok: false, reason: "note" });
  });

  it("reads a rejection; 'Autre' needs a few words", () => {
    expect(parseReject(form({ reason: "NOT_RECEIVED" }))).toEqual({ ok: true, body: { reason: "NOT_RECEIVED" } });
    expect(parseReject(form({ reason: "OTHER", text: "Mauvais compte" }))).toEqual({
      ok: true,
      body: { reason: "OTHER", text: "Mauvais compte" },
    });
    expect(parseReject(form({ reason: "OTHER" }))).toEqual({ ok: false, reason: "note" });
    expect(parseReject(form({ reason: "AMOUNT_MISMATCH", text: "x".repeat(301) }))).toEqual({
      ok: false,
      reason: "note",
    });
    expect(parseReject(form({ reason: "NOPE" }))).toEqual({ ok: false, reason: "reason" });
  });

  it("reads the deposit email and its code", () => {
    expect(parseDepositEmail(form({ email: "loyer@example.test", autodepositDeclared: "on" }))).toEqual({
      ok: true,
      body: { email: "loyer@example.test", autodepositDeclared: true },
    });
    expect(parseDepositEmail(form({ email: "loyer@example.test" }))).toEqual({
      ok: true,
      body: { email: "loyer@example.test", autodepositDeclared: false },
    });
    expect(parseDepositEmail(form({ email: "loyer" }))).toEqual({ ok: false, reason: "email" });
    expect(parseDepositEmail(form({ email: `${"a".repeat(250)}@example.test` }))).toEqual({
      ok: false,
      reason: "email",
    });
    expect(parseDepositEmail(form({}))).toEqual({ ok: false, reason: "email" });
    expect(parseCode(form({ code: "123 456" }))).toEqual({ ok: true, body: { code: "123456" } });
    expect(parseCode(form({ code: "12345" }))).toEqual({ ok: false, reason: "code" });
    expect(parseCode(form({}))).toEqual({ ok: false, reason: "code" });
  });

  it("turns duplicate and large refusals into a warning the tenant may pass", () => {
    expect(outcomeOf({ ok: true })).toEqual({ status: "done" });
    expect(outcomeOf({ ok: false, code: "ledger.signal.duplicate", message: "Déjà" })).toEqual({
      status: "warning",
      warning: "duplicate",
      message: "Déjà",
    });
    expect(outcomeOf({ ok: false, code: "ledger.signal.large", message: undefined })).toMatchObject({
      warning: "large",
    });
    expect(outcomeOf({ ok: false, code: "ledger.signal.decided", message: "Non" })).toEqual({
      status: "refused",
      message: "Non",
    });
    expect(outcomeOf({ ok: false, code: undefined, message: undefined })).toEqual({
      status: "refused",
      message: undefined,
    });
  });

  it("asks to sign in again when the core wants a recent sign-in", () => {
    expect(outcomeOf({ ok: false, code: "auth.reauthentication_required", message: "Reconnectez-vous" })).toEqual({
      status: "reauthenticate",
    });
  });

  it("reads what the core sends", () => {
    expect(tenantRentSchema.parse(rent).signals[0]?.tenantName).toBe("Alex Roy");
    expect(
      tenantRentSchema.parse({
        ...rent,
        balanceStatus: "UNAVAILABLE",
        balance: undefined,
        balanceAfterConfirmation: null,
        suggestedAmount: null,
        overdue: null,
      }),
    ).toMatchObject({ balanceStatus: "UNAVAILABLE", balance: undefined, suggestedAmount: null });
    expect(depositEmailSchema.parse({ autodepositDeclared: false }).email).toBeUndefined();
    const matched = { ...signal, matchingPayment: { entryId: OTHER, amount: CAD(155000), effectiveOn: "2027-01-05" } };
    expect(paymentSignalSchema.parse(matched).matchingPayment?.entryId).toBe(OTHER);
    expect(
      depositEmailListSchema.parse({
        organization: { autodepositDeclared: false },
        buildings: [
          { buildingId: LEASE, buildingName: "Les Érables", email: "b@example.test", autodepositDeclared: true },
        ],
      }).buildings[0]?.buildingName,
    ).toBe("Les Érables");
    expect(
      tenantPaymentPlanProgressSchema.parse({
        leaseId: LEASE,
        status: "ACTIVE",
        paidBeyondRegularRentCents: 5000,
        instalments: [{ dueOn: "2027-01-15", amountCents: 5000, cumulativeDueCents: 5000, status: "PENDING" }],
      }).instalments[0]?.amountCents,
    ).toBe(5000);
  });
});

describe("the rent payment calls to the BFF (FR-TEN-02)", () => {
  beforeEach(() => {
    revalidatePath.mockClear();
    vi.unstubAllGlobals();
  });

  it("reads the rent card, the queue and the deposit email, or nothing when the core fails", async () => {
    const { fetchDepositEmail, fetchPaymentsToConfirm, fetchTenantRent } = await import(
      "@/features/rent-payments/server/rent-payments.service"
    );
    const card = answer(200, rent);
    vi.stubGlobal("fetch", card);
    expect((await fetchTenantRent(LEASE, "fr-CA"))?.leaseId).toBe(LEASE);
    expect(pathOf(card)).toBe(`/pages/my-rent/${LEASE}`);
    expect(await fetchTenantRent("nope", "fr-CA")).toBeNull();
    vi.stubGlobal("fetch", answer(200, { items: [signal] }));
    expect(await fetchPaymentsToConfirm("fr-CA")).toHaveLength(1);
    vi.stubGlobal("fetch", answer(200, { email: "loyer@example.test", autodepositDeclared: true }));
    expect((await fetchDepositEmail("fr-CA"))?.email).toBe("loyer@example.test");
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await fetchTenantRent(LEASE, "fr-CA")).toBeNull();
    expect(await fetchPaymentsToConfirm("fr-CA")).toBeNull();
    expect(await fetchDepositEmail("fr-CA")).toBeNull();
  });

  it("reads tenant payment-plan progress through the independent page relay", async () => {
    const { fetchTenantPaymentPlanProgress } = await import("@/features/rent-payments/server/rent-payments.service");
    const response = {
      leaseId: LEASE,
      status: "ACTIVE",
      paidBeyondRegularRentCents: 10_000,
      instalments: [{ dueOn: "2027-01-15", amountCents: 5000, cumulativeDueCents: 5000, status: "PENDING" }],
    };
    const fetcher = answer(200, response);
    vi.stubGlobal("fetch", fetcher);
    expect(await fetchTenantPaymentPlanProgress(LEASE, "fr-CA")).toEqual(response);
    expect(pathOf(fetcher)).toBe(`/pages/my-payment-plan/${LEASE}`);
    expect(await fetchTenantPaymentPlanProgress("nope", "fr-CA")).toBeNull();
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await fetchTenantPaymentPlanProgress(LEASE, "fr-CA")).toBeNull();
  });

  it("signals a payment once per key, and passes a warning back", async () => {
    const { signalPayment } = await import("@/features/rent-payments/server/rent-payments.service");
    const fetcher = answer(201, rent);
    vi.stubGlobal("fetch", fetcher);
    expect(await signalPayment(LEASE, KEY, form(goodSignal), "fr-CA")).toEqual({ status: "done" });
    expect(pathOf(fetcher)).toBe(`/actions/signal-payment/${LEASE}`);
    expect(bodyOf(fetcher)).toEqual({ amountCents: 155000, sentOn: "2027-01-05", method: "INTERAC" });
    expect(await signalPayment("nope", KEY, form(goodSignal), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await signalPayment(LEASE, "short", form(goodSignal), "fr-CA")).toEqual({
      status: "invalid",
      reason: "id",
    });
    expect(await signalPayment(LEASE, KEY, form({}), "fr-CA")).toEqual({ status: "invalid", reason: "amount" });
    vi.stubGlobal("fetch", answer(409, { code: "ledger.signal.duplicate", detail: "Déjà signalé" }));
    expect(await signalPayment(LEASE, KEY, form(goodSignal), "fr-CA")).toEqual({
      status: "warning",
      warning: "duplicate",
      message: "Déjà signalé",
    });
  });

  it("cancels a signal, with or without a reason", async () => {
    const { cancelSignal } = await import("@/features/rent-payments/server/rent-payments.service");
    const fetcher = answer(200, rent);
    vi.stubGlobal("fetch", fetcher);
    expect(await cancelSignal(LEASE, SIGNAL, form({ reason: " Erreur " }), "fr-CA")).toEqual({ status: "done" });
    expect(pathOf(fetcher)).toBe(`/actions/cancel-payment-signal/${LEASE}/${SIGNAL}`);
    expect(bodyOf(fetcher)).toEqual({ reason: "Erreur" });
    await cancelSignal(LEASE, SIGNAL, form({ reason: "  " }), "fr-CA");
    expect(bodyOf(fetcher, 1)).toEqual({});
    await cancelSignal(LEASE, SIGNAL, form({}), "fr-CA");
    expect(bodyOf(fetcher, 2)).toEqual({});
    expect(await cancelSignal(LEASE, "nope", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await cancelSignal("nope", SIGNAL, form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
  });

  it("lets the landlord confirm, confirm another amount, or reject", async () => {
    const { confirmDifferent, confirmSignals, rejectSignal } = await import(
      "@/features/rent-payments/server/rent-payments.service"
    );
    const fetcher = answer(200, {});
    vi.stubGlobal("fetch", fetcher);
    expect(await confirmSignals(KEY, form({ signalId: SIGNAL, receivedOn: "2027-01-06" }), "fr-CA")).toEqual({
      status: "done",
    });
    expect(pathOf(fetcher)).toBe("/actions/confirm-payment-signals");
    expect(await confirmSignals("x", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await confirmSignals(KEY, form({}), "fr-CA")).toEqual({ status: "invalid", reason: "selection" });

    const different = { amount: "1500", receivedOn: "2027-01-06", note: "Partiel" };
    expect(await confirmDifferent(SIGNAL, KEY, form(different), "fr-CA")).toEqual({ status: "done" });
    expect(pathOf(fetcher, 1)).toBe(`/actions/confirm-payment-signal-different/${SIGNAL}`);
    expect(await confirmDifferent("nope", KEY, form(different), "fr-CA")).toEqual({
      status: "invalid",
      reason: "id",
    });
    expect(await confirmDifferent(SIGNAL, KEY, form({}), "fr-CA")).toEqual({ status: "invalid", reason: "amount" });

    expect(await rejectSignal(SIGNAL, form({ reason: "NOT_RECEIVED" }), "fr-CA")).toEqual({ status: "done" });
    expect(pathOf(fetcher, 2)).toBe(`/actions/reject-payment-signal/${SIGNAL}`);
    expect(await rejectSignal("nope", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await rejectSignal(SIGNAL, form({}), "fr-CA")).toEqual({ status: "invalid", reason: "reason" });
  });

  it("sets and verifies the deposit email", async () => {
    const { setDepositEmail, verifyDepositEmail } = await import(
      "@/features/rent-payments/server/rent-payments.service"
    );
    const fetcher = answer(200, { autodepositDeclared: false });
    vi.stubGlobal("fetch", fetcher);
    expect(await setDepositEmail(form({ email: "loyer@example.test" }), "fr-CA")).toEqual({ status: "done" });
    expect(pathOf(fetcher)).toBe("/actions/set-deposit-email");
    expect(await setDepositEmail(form({}), "fr-CA")).toEqual({ status: "invalid", reason: "email" });
    expect(await verifyDepositEmail(form({ code: "123456" }), "fr-CA")).toEqual({ status: "done" });
    expect(pathOf(fetcher, 1)).toBe("/actions/verify-deposit-email");
    expect(await verifyDepositEmail(form({}), "fr-CA")).toEqual({ status: "invalid", reason: "code" });
    vi.stubGlobal(
      "fetch",
      answer(422, {
        code: "ledger.deposit_email.wrong_code",
        detail: "Ce code ne correspond pas. Vérifiez le courriel reçu.",
      }),
    );
    expect(await verifyDepositEmail(form({ code: "123456" }), "fr-CA")).toEqual({
      status: "refused",
      message: "Ce code ne correspond pas. Vérifiez le courriel reçu.",
    });
  });

  it("refreshes the right page only after a success", async () => {
    const actions = await import("@/features/rent-payments/server/rent-payments.actions");
    vi.stubGlobal("fetch", answer(200, rent));
    await actions.signalPaymentAction(LEASE, KEY, form(goodSignal));
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/tenant/[leaseId]", "page");
    await actions.cancelSignalAction(LEASE, SIGNAL, form({}));
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/tenant/[leaseId]", "page");
    await actions.confirmSignalsAction(KEY, form({ signalId: SIGNAL, receivedOn: "2027-01-06" }));
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/payments", "page");
    await actions.confirmDifferentAction(SIGNAL, KEY, form({ amount: "10", receivedOn: "2027-01-06", note: "x" }));
    await actions.rejectSignalAction(SIGNAL, form({ reason: "NOT_RECEIVED" }));
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/payments", "page");
    await actions.setDepositEmailAction(form({ email: "loyer@example.test" }));
    await actions.verifyDepositEmailAction(form({ code: "123456" }));
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/settings/organization", "page");
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/buildings/[id]", "page");
    expect(revalidatePath).toHaveBeenCalledTimes(9);
    revalidatePath.mockClear();
    await actions.signalPaymentAction("nope", KEY, form(goodSignal));
    await actions.verifyDepositEmailAction(form({}));
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("reads the history and links a signal to a payment already recorded (BR-10)", async () => {
    const { fetchDecidedSignals, linkSignal } = await import("@/features/rent-payments/server/rent-payments.service");
    const history = answer(200, { items: [{ ...signal, state: "CONFIRMED", decidedAt: "2027-01-06T15:00:00Z" }] });
    vi.stubGlobal("fetch", history);
    expect(await fetchDecidedSignals("fr-CA")).toHaveLength(1);
    expect((history.mock.calls[0] as unknown as [URL])[0].search).toBe("?status=DECIDED");
    const fetcher = answer(200, { items: [] });
    vi.stubGlobal("fetch", fetcher);
    expect(await linkSignal(SIGNAL, OTHER, "fr-CA")).toEqual({ status: "done" });
    expect(pathOf(fetcher)).toBe(`/actions/link-payment-signal/${SIGNAL}`);
    expect(bodyOf(fetcher)).toEqual({ entryId: OTHER });
    expect(await linkSignal("nope", OTHER, "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await linkSignal(SIGNAL, "nope", "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await fetchDecidedSignals("fr-CA")).toBeNull();
  });

  it("gives a building its own deposit email, and takes it back", async () => {
    const { fetchDepositEmails, removeBuildingDepositEmail, setDepositEmail, verifyDepositEmail } = await import(
      "@/features/rent-payments/server/rent-payments.service"
    );
    const list = { organization: { email: "org@example.test", autodepositDeclared: true }, buildings: [] };
    vi.stubGlobal("fetch", answer(200, list));
    expect((await fetchDepositEmails("fr-CA"))?.organization.email).toBe("org@example.test");
    const fetcher = answer(200, { autodepositDeclared: false });
    vi.stubGlobal("fetch", fetcher);
    expect(await setDepositEmail(form({ email: "b@example.test" }), "fr-CA", LEASE)).toEqual({ status: "done" });
    expect((fetcher.mock.calls[0] as unknown as [URL])[0].search).toBe(`?buildingId=${LEASE}`);
    expect(await verifyDepositEmail(form({ code: "123456" }), "fr-CA", LEASE)).toEqual({ status: "done" });
    expect((fetcher.mock.calls[1] as unknown as [URL])[0].search).toBe(`?buildingId=${LEASE}`);
    expect(await removeBuildingDepositEmail(LEASE, "fr-CA")).toEqual({ status: "done" });
    expect(pathOf(fetcher, 2)).toBe(`/actions/remove-building-deposit-email/${LEASE}`);
    expect(await setDepositEmail(form({ email: "b@example.test" }), "fr-CA", "nope")).toEqual({
      status: "invalid",
      reason: "id",
    });
    expect(await verifyDepositEmail(form({ code: "123456" }), "fr-CA", "nope")).toEqual({
      status: "invalid",
      reason: "id",
    });
    expect(await removeBuildingDepositEmail("nope", "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    vi.stubGlobal("fetch", answer(403, { code: "auth.reauthentication_required", detail: "Reconnectez-vous" }));
    expect(await setDepositEmail(form({ email: "b@example.test" }), "fr-CA", LEASE)).toEqual({
      status: "reauthenticate",
    });
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await fetchDepositEmails("fr-CA")).toBeNull();
  });

  it("links, reads the history and removes a building's address through the actions", async () => {
    const actions = await import("@/features/rent-payments/server/rent-payments.actions");
    vi.stubGlobal("fetch", answer(200, { items: [] }));
    expect(await actions.decidedSignalsAction()).toEqual([]);
    await actions.linkSignalAction(SIGNAL, OTHER);
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/payments", "page");
    vi.stubGlobal("fetch", answer(200, { organization: { autodepositDeclared: false }, buildings: [] }));
    await actions.removeBuildingDepositEmailAction(LEASE);
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/buildings/[id]", "page");
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/settings/organization", "page");
  });
});

describe("a rejection text that mentions a forbidden action (FR-ARR-06)", () => {
  it("is marked so the dialog explains and offers what to do instead", () => {
    expect(outcomeOf({ ok: false, code: "text.self_help_blocked", message: "Action interdite" })).toEqual({
      status: "refused",
      message: "Action interdite",
      selfHelp: true,
    });
  });
});
