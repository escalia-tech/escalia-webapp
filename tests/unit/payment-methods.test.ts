import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  leasePaymentMethodsSchema,
  parseAccepted,
  parseChoice,
  parseDecision,
  parseInstruction,
  parseRequest,
  pendingOf,
  tenantPaymentMethodSchema,
} from "@/features/payment-methods/schemas/payment-methods.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
vi.mock("@/server/config/env", () => ({ getServerEnv: () => ({ bffBaseUrl: "http://bff.test" }) }));

const LEASE = "0197a000-0000-7000-8000-000000000002";
const REQUEST = "0197a000-0000-7000-8000-000000000003";
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const urlOf = (fetcher: ReturnType<typeof answer>, call = 0) => (fetcher.mock.calls[call] as unknown as [URL])[0];
const bodyOf = (fetcher: ReturnType<typeof answer>, call = 0) =>
  JSON.parse(String((fetcher.mock.calls[call] as unknown as [URL, RequestInit])[1].body));

function form(values: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    for (const one of Array.isArray(value) ? value : [value]) data.append(name, one);
  }
  return data;
}

const request = {
  id: REQUEST,
  kind: "REMOVE_METHOD",
  method: "CHEQUE",
  personId: LEASE,
  tenantName: "Alex Roy",
  state: "PENDING",
  createdAt: "2027-01-05T12:00:00Z",
};
const tenant = {
  accepted: ["INTERAC", "CHEQUE"],
  method: "CHEQUE",
  chosen: true,
  chequeAccepted: true,
  postdatedChequesVoluntary: false,
  requests: [request, { ...request, id: LEASE, state: "DECLINED", reason: "Non" }],
};
const lease = {
  hasTerms: true,
  accepted: ["INTERAC"],
  tenants: [{ personId: LEASE, name: "Alex Roy", method: "INTERAC", chosen: false, postdatedChequesVoluntary: false }],
  requests: [],
};

describe("what the tenant and the landlord choose (FR-TEN-03)", () => {
  it("reads the tenant's choice and voluntary post-dated cheques (BR-3, BR-4)", () => {
    expect(parseChoice(form({ method: "CHEQUE", postdated: "on" }))).toEqual({
      ok: true,
      body: { method: "CHEQUE", postdatedChequesVoluntary: true },
    });
    expect(parseChoice(form({ method: "INTERAC" }))).toEqual({
      ok: true,
      body: { method: "INTERAC", postdatedChequesVoluntary: false },
    });
    expect(parseChoice(form({ method: "BITCOIN" }))).toEqual({ ok: false, reason: "method" });
    expect(parseChoice(form({}))).toEqual({ ok: false, reason: "method" });
  });

  it("reads a request for another method; OTHER says what it is (BR-5)", () => {
    expect(parseRequest(form({ method: "CASH" }))).toEqual({ ok: true, body: { method: "CASH" } });
    expect(parseRequest(form({ method: "CASH", note: " Payé comptant " }))).toEqual({
      ok: true,
      body: { method: "CASH", note: "Payé comptant" },
    });
    expect(parseRequest(form({ method: "OTHER", note: " " }))).toEqual({ ok: false, reason: "note" });
    expect(parseRequest(form({ method: "CASH", note: "x".repeat(501) }))).toEqual({ ok: false, reason: "note" });
    expect(parseRequest(form({}))).toEqual({ ok: false, reason: "method" });
  });

  it("reads the accepted methods, in BR-1 order, OTHER with its label (BR-1)", () => {
    expect(parseAccepted(form({ methods: ["CHEQUE", "INTERAC"] }))).toEqual({
      ok: true,
      body: { methods: ["INTERAC", "CHEQUE"] },
    });
    expect(parseAccepted(form({}))).toEqual({ ok: false, reason: "methods" });
    expect(parseAccepted(form({ methods: ["OTHER"] }))).toEqual({ ok: false, reason: "otherLabel" });
    expect(parseAccepted(form({ methods: ["OTHER"], otherMethodLabel: "x".repeat(61) }))).toEqual({
      ok: false,
      reason: "otherLabel",
    });
    expect(parseAccepted(form({ methods: ["OTHER"], otherMethodLabel: " PayPal " }))).toEqual({
      ok: true,
      body: { methods: ["OTHER"], otherMethodLabel: "PayPal" },
    });
  });

  it("reads a decision: a landlord's refusal needs a reason, a tenant's does not", () => {
    expect(parseDecision(form({ accept: "true", reason: "ignored" }), true)).toEqual({
      ok: true,
      body: { accept: true },
    });
    expect(parseDecision(form({ accept: "false" }), true)).toEqual({ ok: false, reason: "reason" });
    expect(parseDecision(form({ accept: "false" }), false)).toEqual({ ok: true, body: { accept: false } });
    expect(parseDecision(form({ accept: "false", reason: "Non" }), true)).toEqual({
      ok: true,
      body: { accept: false, reason: "Non" },
    });
    expect(parseDecision(form({ accept: "false", reason: "x".repeat(501) }), true)).toEqual({
      ok: false,
      reason: "reason",
    });
  });

  it("reads one method's instructions (BR-7)", () => {
    expect(parseInstruction(form({ method: "CHEQUE", textFr: " À l'ordre de X ", textEn: "" }))).toEqual({
      ok: true,
      body: { method: "CHEQUE", textFr: "À l'ordre de X" },
    });
    expect(parseInstruction(form({ method: "CASH", textEn: "At the office" }))).toEqual({
      ok: true,
      body: { method: "CASH", textEn: "At the office" },
    });
    expect(parseInstruction(form({ method: "CASH" }))).toEqual({ ok: true, body: { method: "CASH" } });
    expect(parseInstruction(form({ method: "CASH", textEn: "x".repeat(501) }))).toEqual({ ok: false, reason: "text" });
    expect(parseInstruction(form({ method: "CASH", textFr: "x".repeat(501) }))).toEqual({ ok: false, reason: "text" });
    expect(parseInstruction(form({}))).toEqual({ ok: false, reason: "method" });
  });

  it("reads the views of the core and keeps the pending requests", () => {
    const view = tenantPaymentMethodSchema.parse(tenant);
    expect(pendingOf(view.requests)).toHaveLength(1);
    expect(leasePaymentMethodsSchema.parse(lease).tenants[0]?.chosen).toBe(false);
  });
});

describe("the payment method calls to the BFF (FR-TEN-03)", () => {
  beforeEach(() => {
    revalidatePath.mockClear();
    vi.unstubAllGlobals();
  });

  it("reads the tenant's, the lease's and the organization's views, or nothing", async () => {
    const service = await import("@/features/payment-methods/server/payment-methods.service");
    vi.stubGlobal("fetch", answer(200, tenant));
    expect((await service.fetchTenantPaymentMethod(LEASE, "fr-CA"))?.method).toBe("CHEQUE");
    vi.stubGlobal("fetch", answer(200, lease));
    expect((await service.fetchLeasePaymentMethods(LEASE, "fr-CA"))?.hasTerms).toBe(true);
    vi.stubGlobal("fetch", answer(200, { items: [{ method: "CHEQUE", textFr: "X" }] }));
    expect(await service.fetchPaymentInstructions("fr-CA")).toHaveLength(1);
    expect(await service.fetchTenantPaymentMethod("nope", "fr-CA")).toBeNull();
    expect(await service.fetchLeasePaymentMethods("nope", "fr-CA")).toBeNull();
    vi.stubGlobal("fetch", answer(500, {}));
    await expect(service.fetchTenantPaymentMethod(LEASE, "fr-CA")).rejects.toThrow();
    await expect(service.fetchLeasePaymentMethods(LEASE, "fr-CA")).rejects.toThrow();
    expect(await service.fetchPaymentInstructions("fr-CA")).toBeNull();
  });

  it("sends each action, refusing what the form can check", async () => {
    const service = await import("@/features/payment-methods/server/payment-methods.service");
    const fetcher = answer(200, tenant);
    vi.stubGlobal("fetch", fetcher);
    const invalid = (reason: string) => ({ status: "invalid", reason });
    expect(await service.choosePaymentMethod("nope", form({}), "fr-CA")).toEqual(invalid("id"));
    expect(await service.choosePaymentMethod(LEASE, form({}), "fr-CA")).toEqual(invalid("method"));
    expect(await service.requestPaymentMethod("nope", form({}), "fr-CA")).toEqual(invalid("id"));
    expect(await service.requestPaymentMethod(LEASE, form({}), "fr-CA")).toEqual(invalid("method"));
    expect(await service.answerPaymentMethodRequest(LEASE, "nope", form({}), "fr-CA")).toEqual(invalid("id"));
    expect(
      await service.answerPaymentMethodRequest(LEASE, REQUEST, form({ reason: "x".repeat(501) }), "fr-CA"),
    ).toEqual(invalid("reason"));
    expect(await service.setAcceptedPaymentMethods("nope", form({}), "fr-CA")).toEqual(invalid("id"));
    expect(await service.setAcceptedPaymentMethods(LEASE, form({}), "fr-CA")).toEqual(invalid("methods"));
    expect(await service.decidePaymentMethodRequest("nope", REQUEST, form({}), "fr-CA")).toEqual(invalid("id"));
    expect(await service.decidePaymentMethodRequest(LEASE, REQUEST, form({ accept: "false" }), "fr-CA")).toEqual(
      invalid("reason"),
    );
    expect(await service.setPaymentInstructions(form({}), "fr-CA")).toEqual(invalid("method"));
    expect(fetcher).not.toHaveBeenCalled();

    expect(await service.choosePaymentMethod(LEASE, form({ method: "CHEQUE" }), "fr-CA")).toEqual({ status: "done" });
    expect(urlOf(fetcher).pathname).toBe(`/actions/choose-payment-method/${LEASE}`);
    expect(await service.requestPaymentMethod(LEASE, form({ method: "CASH" }), "fr-CA")).toEqual({ status: "done" });
    expect(urlOf(fetcher, 1).pathname).toBe(`/actions/request-payment-method-change/${LEASE}`);
    expect(await service.answerPaymentMethodRequest(LEASE, REQUEST, form({ accept: "true" }), "fr-CA")).toEqual({
      status: "done",
    });
    expect(urlOf(fetcher, 2).pathname).toBe(`/actions/answer-payment-method-request/${LEASE}/${REQUEST}`);
    expect(bodyOf(fetcher, 2)).toEqual({ accept: true });
    expect(await service.setAcceptedPaymentMethods(LEASE, form({ methods: "INTERAC" }), "fr-CA")).toEqual({
      status: "done",
    });
    expect(bodyOf(fetcher, 3)).toEqual({ methods: ["INTERAC"] });
    expect(
      await service.decidePaymentMethodRequest(LEASE, REQUEST, form({ accept: "false", reason: "Non" }), "fr-CA"),
    ).toEqual({ status: "done" });
    expect(urlOf(fetcher, 4).pathname).toBe(`/actions/decide-payment-method-request/${LEASE}/${REQUEST}`);
    expect(await service.setPaymentInstructions(form({ method: "CHEQUE", textFr: "X" }), "fr-CA")).toEqual({
      status: "done",
    });
    expect(urlOf(fetcher, 5).pathname).toBe("/actions/set-payment-instructions");
  });

  it("refreshes the page only when it worked, and flags a self-help text (FR-ARR-06)", async () => {
    const actions = await import("@/features/payment-methods/server/payment-methods.actions");
    vi.stubGlobal("fetch", answer(200, tenant));
    expect((await actions.choosePaymentMethodAction(LEASE, form({ method: "CHEQUE" }))).status).toBe("done");
    expect((await actions.requestPaymentMethodAction(LEASE, form({ method: "CASH" }))).status).toBe("done");
    expect((await actions.answerPaymentMethodRequestAction(LEASE, REQUEST, form({ accept: "true" }))).status).toBe(
      "done",
    );
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/tenant/[leaseId]", "page");
    vi.stubGlobal("fetch", answer(200, lease));
    expect((await actions.setAcceptedPaymentMethodsAction(LEASE, form({ methods: "INTERAC" }))).status).toBe("done");
    expect((await actions.decidePaymentMethodRequestAction(LEASE, REQUEST, form({ accept: "true" }))).status).toBe(
      "done",
    );
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/leases/[leaseId]", "page");
    vi.stubGlobal("fetch", answer(200, { items: [] }));
    expect((await actions.setPaymentInstructionsAction(form({ method: "CASH" }))).status).toBe("done");
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/settings/organization", "page");
    revalidatePath.mockClear();
    vi.stubGlobal("fetch", answer(422, { code: "text.self_help_blocked", detail: "Bloqué" }));
    expect(await actions.setPaymentInstructionsAction(form({ method: "CASH", textFr: "On coupe l'eau" }))).toEqual({
      status: "refused",
      message: "Bloqué",
      selfHelp: true,
    });
    vi.stubGlobal(
      "fetch",
      answer(422, {
        code: "lease.payment_method.not_accepted",
        detail:
          "Ce mode de paiement n'est pas accepté pour votre bail. Vous pouvez demander à votre locateur de l'accepter.",
      }),
    );
    expect(await actions.choosePaymentMethodAction(LEASE, form({ method: "CASH" }))).toEqual({
      status: "refused",
      message:
        "Ce mode de paiement n'est pas accepté pour votre bail. Vous pouvez demander à votre locateur de l'accepter.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
