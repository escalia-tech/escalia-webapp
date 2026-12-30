import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  finalBalance,
  leaseMoveOutSchema,
  parseCreditRefund,
  parseForwarding,
  parseKeys,
  tenantMoveOutSchema,
} from "@/features/move-out/schemas/move-out.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
const env = { bffBaseUrl: "http://bff.test" as string | undefined, nodeEnv: "test" };
vi.mock("@/server/config/env", () => ({ getServerEnv: () => env }));

const LEASE = "0197a000-0000-7000-8000-0000000000f1";
const DATES = { opensOn: "2027-03-01", endDate: "2027-03-31", readOnlyFrom: "2027-04-01", accessUntil: "2028-03-31" };
const TENANT = { leaseId: LEASE, cause: "NON_RENEWAL_BY_TENANT", dates: DATES, readOnly: false, role: "TENANT" };
const answer = (status: number, body: unknown) =>
  vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify(body), { status }));
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
};

beforeEach(() => {
  revalidatePath.mockClear();
  vi.unstubAllGlobals();
});

describe("FR-TEN-07 BR-1: the move-out checklist", () => {
  it("an address, or the choice not to give it; never neither, never too long", () => {
    expect(parseForwarding(form({ address: " 12 rue des Érables, Laval " }))).toEqual({
      ok: true,
      body: { address: "12 rue des Érables, Laval", declined: false },
    });
    expect(parseForwarding(form({ address: "ignored", declined: "on" }))).toEqual({
      ok: true,
      body: { address: null, declined: true },
    });
    expect(parseForwarding(form({}))).toEqual({ ok: false, reason: "address" });
    expect(parseForwarding(form({ address: "x".repeat(301) }))).toEqual({ ok: false, reason: "addressLong" });
  });

  it("the keys: a day, 0 to 99 keys, an optional note", () => {
    expect(parseKeys(form({ returnedOn: "2027-03-31", count: "2", note: "Une puce" }))).toEqual({
      ok: true,
      body: { returnedOn: "2027-03-31", count: 2, note: "Une puce" },
    });
    expect(parseKeys(form({ returnedOn: "2027-03-31", count: "0" }))).toEqual({
      ok: true,
      body: { returnedOn: "2027-03-31", count: 0, note: null },
    });
    expect(parseKeys(form({ returnedOn: "31/03/2027", count: "2" }))).toEqual({ ok: false, reason: "date" });
    expect(parseKeys(form({ returnedOn: "2027-03-31", count: "100" }))).toEqual({ ok: false, reason: "count" });
    expect(parseKeys(form({ returnedOn: "2027-03-31", count: "" }))).toEqual({ ok: false, reason: "count" });
    expect(parseKeys(form({ returnedOn: "2027-03-31", count: "1", note: "x".repeat(501) }))).toEqual({
      ok: false,
      reason: "note",
    });
  });

  it("states the final balance: none, due, or a credit to refund", () => {
    expect(finalBalance(0, 0)).toEqual({ kind: "none" });
    expect(finalBalance(12_500, 0)).toEqual({ kind: "due", cents: 12_500 });
    expect(finalBalance(0, 10_000)).toEqual({ kind: "credit", cents: 10_000 });
    expect(finalBalance(-10_000, 0)).toEqual({ kind: "credit", cents: 10_000 });
  });

  it("parses a credit refund in cents and rejects invalid dates, amounts, and methods", () => {
    expect(parseCreditRefund(form({ date: "2027-03-31", amount: "125.50", method: "INTERAC" }))).toEqual({
      ok: true,
      body: { date: "2027-03-31", amountCents: 12_550, method: "INTERAC", note: null },
    });
    expect(parseCreditRefund(form({ date: "bad", amount: "125.50", method: "INTERAC" }))).toEqual({
      ok: false,
      reason: "date",
    });
    expect(parseCreditRefund(form({ date: "2027-03-31", amount: "0", method: "INTERAC" }))).toEqual({
      ok: false,
      reason: "amount",
    });
    expect(parseCreditRefund(form({ date: "2027-03-31", amount: "125.50", method: "CRYPTO" }))).toEqual({
      ok: false,
      reason: "method",
    });
  });

  it("reads the core's views", () => {
    expect(tenantMoveOutSchema.parse(TENANT).dates.endDate).toBe("2027-03-31");
    expect(
      leaseMoveOutSchema.parse({
        leaseId: LEASE,
        cause: "END_OF_LEASE",
        dates: DATES,
        opened: false,
        people: [{ personId: LEASE, name: "Alex Roy", role: "TENANT", forwarding: { declined: true, updatedAt: "x" } }],
      }).people[0]?.forwarding?.declined,
    ).toBe(true);
  });
});

describe("FR-TEN-07 through the BFF", () => {
  it("no case yet is nothing to show, not an error", async () => {
    const { fetchTenantMoveOut, fetchLeaseMoveOut } = await import("@/features/move-out/server/move-out.service");
    vi.stubGlobal("fetch", answer(404, { code: "lease.move_out.none" }));
    expect(await fetchTenantMoveOut(LEASE, "fr-CA")).toBeUndefined();
    expect(await fetchLeaseMoveOut(LEASE, "fr-CA")).toBeUndefined();
    expect(await fetchTenantMoveOut("nope", "fr-CA")).toBeUndefined();

    const read = answer(200, TENANT);
    vi.stubGlobal("fetch", read);
    expect((await fetchTenantMoveOut(LEASE, "fr-CA"))?.cause).toBe("NON_RENEWAL_BY_TENANT");
    expect(String(read.mock.calls[0]?.[0])).toBe(`http://bff.test/pages/my-move-out?leaseId=${LEASE}`);
  });

  it("sends the address, the confirmation and the keys, and refreshes the right page only when it worked", async () => {
    const { setForwardingAction, confirmKeysAction, recordKeysAction } = await import(
      "@/features/move-out/server/move-out.actions"
    );
    const sent = answer(200, TENANT);
    vi.stubGlobal("fetch", sent);
    expect((await setForwardingAction(LEASE, form({ address: "12 rue A" }))).status).toBe("done");
    expect(String(sent.mock.calls[0]?.[0])).toBe(`http://bff.test/actions/set-forwarding-address/${LEASE}`);
    expect(JSON.parse(String((sent.mock.calls[0]?.[1] as RequestInit | undefined)?.body))).toEqual({
      address: "12 rue A",
      declined: false,
    });
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/tenant/[leaseId]", "page");

    expect((await recordKeysAction(LEASE, form({ returnedOn: "2027-03-31", count: "2" }))).status).toBe("done");
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/leases/[leaseId]", "page");

    revalidatePath.mockClear();
    vi.stubGlobal(
      "fetch",
      answer(409, {
        code: "lease.move_out.no_keys",
        detail: "Votre locateur n'a pas encore indiqué la remise des clés.",
      }),
    );
    expect(await confirmKeysAction(LEASE)).toEqual({
      status: "refused",
      message: "Votre locateur n'a pas encore indiqué la remise des clés.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(await recordKeysAction(LEASE, form({ returnedOn: "x", count: "2" }))).toEqual({
      status: "invalid",
      reason: "date",
    });
  });

  it("records a credit refund with the same idempotency key on retry", async () => {
    const { recordCreditRefund } = await import("@/features/move-out/server/move-out.service");
    const sent = answer(201, { leaseId: LEASE });
    vi.stubGlobal("fetch", sent);
    const fields = form({ date: "2027-03-31", amount: "125.50", method: "INTERAC" });

    expect(await recordCreditRefund(LEASE, "credit-refund-abc-123", fields, "fr-CA")).toEqual({ status: "done" });
    expect(String(sent.mock.calls[0]?.[0])).toBe(`http://bff.test/actions/record-credit-refund/${LEASE}`);
    const request = sent.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(request?.headers).toMatchObject({ "idempotency-key": "credit-refund-abc-123" });
    expect(JSON.parse(String(request?.body))).toEqual({
      date: "2027-03-31",
      amountCents: 12_550,
      method: "INTERAC",
      note: null,
    });

    vi.stubGlobal("fetch", answer(409, { code: "ledger.credit.exceeds" }));
    expect(await recordCreditRefund(LEASE, "credit-refund-abc-123", fields, "fr-CA")).toMatchObject({
      status: "refused",
    });
  });
});
