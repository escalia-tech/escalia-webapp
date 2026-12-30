import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  parseYear,
  receiptListSchema,
  statementListSchema,
  statementYears,
} from "@/features/leases/schemas/receipts.schema";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
    get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
  }),
}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
vi.mock("@/server/config/env", () => ({ getServerEnv: () => ({ bffBaseUrl: "http://bff.test" }) }));

const LEASE = "0197a000-0000-7000-8000-000000000001";
const RECEIPT = "0197a000-0000-7000-8000-000000000002";
const money = { amountCents: 155_000, currency: "CAD" };
const receipt = {
  id: RECEIPT,
  leaseId: LEASE,
  number: "R-2027-000001",
  paymentEntryId: "e1",
  paymentDate: "2027-01-05",
  amount: money,
  issuedAt: "2027-01-05T15:00:00Z",
  documentId: "d1",
  language: "fr",
};
const statement = {
  id: "s1",
  leaseId: LEASE,
  personId: "p1",
  year: 2026,
  documentId: "d2",
  generatedAt: "2027-01-15T11:00:00Z",
  totalPaid: money,
};
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const year = (value: string) => {
  const form = new FormData();
  form.set("year", value);
  return form;
};

describe("receipts and yearly statements (FR-LEDG-03)", () => {
  beforeEach(() => revalidatePath.mockClear());

  it("reads receipts, voided or not, and statements", () => {
    expect(receiptListSchema.parse({ items: [receipt] }).items[0]?.voidedAt).toBeUndefined();
    const voided = { ...receipt, voidedAt: "2027-01-06T10:00:00Z", voidReason: "Chèque refusé" };
    expect(receiptListSchema.parse({ items: [voided] }).items[0]?.voidReason).toBe("Chèque refusé");
    expect(receiptListSchema.safeParse({ items: [{ ...receipt, language: "es" }] }).success).toBe(false);
    expect(statementListSchema.parse({ items: [statement] }).items[0]?.year).toBe(2026);
  });

  it("BR-6: only a year that has ended, from 2000 on", () => {
    expect(parseYear("2026", 2027)).toBe(2026);
    expect(parseYear("2027", 2027)).toBeNull();
    expect(parseYear("1999", 2027)).toBeNull();
    expect(parseYear("26", 2027)).toBeNull();
    expect(parseYear(null, 2027)).toBeNull();
    expect(parseYear(new File(["x"], "x"), 2027)).toBeNull();
    expect(statementYears(2027)).toEqual([2026, 2025, 2024, 2023, 2022]);
    expect(statementYears(2002)).toEqual([2001, 2000]);
  });

  it("reads the four lists, or null when the core cannot", async () => {
    const service = await import("@/features/leases/server/receipts.service");
    vi.stubGlobal("fetch", answer(200, { items: [receipt] }));
    expect((await service.fetchLeaseReceipts(LEASE, "fr-CA"))?.items).toHaveLength(1);
    expect((await service.fetchTenantReceipts(LEASE, "fr-CA"))?.items).toHaveLength(1);
    vi.stubGlobal("fetch", answer(200, { items: [statement] }));
    expect((await service.fetchLeaseStatements(LEASE, "fr-CA"))?.items).toHaveLength(1);
    expect((await service.fetchTenantStatements(LEASE, "fr-CA"))?.items).toHaveLength(1);
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await service.fetchLeaseReceipts(LEASE, "fr-CA")).toBeNull();
    expect(await service.fetchLeaseStatements(LEASE, "fr-CA")).toBeNull();
    expect(await service.fetchTenantReceipts(LEASE, "fr-CA")).toBeNull();
    expect(await service.fetchTenantStatements(LEASE, "fr-CA")).toBeNull();
  });

  it("BR-4: sends a receipt again, and reports a refusal", async () => {
    const { resendReceiptAction } = await import("@/features/leases/server/receipts.actions");
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetcher);
    expect(await resendReceiptAction(LEASE, RECEIPT)).toEqual({ status: "done" });
    const [url] = fetcher.mock.calls[0] as unknown as [URL];
    expect(url.pathname).toBe(`/actions/resend-receipt/${LEASE}/${RECEIPT}`);
    vi.stubGlobal("fetch", answer(404, { code: "ledger.receipt_not_found", detail: "Reçu introuvable." }));
    expect(await resendReceiptAction(LEASE, RECEIPT)).toEqual({ status: "refused", message: "Reçu introuvable." });
    expect(await resendReceiptAction("nope", RECEIPT)).toEqual({ status: "invalid", reason: "id" });
  });

  it("BR-6: prepares the statements of a year and refreshes the lease", async () => {
    const { generateStatementsAction } = await import("@/features/leases/server/receipts.actions");
    const last = String(new Date().getFullYear() - 1);
    const fetcher = answer(201, { items: [statement] });
    vi.stubGlobal("fetch", fetcher);
    expect(await generateStatementsAction(LEASE, year(last))).toEqual({ status: "done" });
    const [, init] = fetcher.mock.calls[0] as unknown as [URL, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ year: Number(last) });
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/leases/[leaseId]", "page");
    revalidatePath.mockClear();
    vi.stubGlobal(
      "fetch",
      answer(422, { code: "ledger.statement.year", detail: "Le relevé annuel porte sur une année terminée." }),
    );
    expect(await generateStatementsAction(LEASE, year(last))).toEqual({
      status: "refused",
      message: "Le relevé annuel porte sur une année terminée.",
    });
    expect(await generateStatementsAction(LEASE, year("1999"))).toEqual({ status: "invalid", reason: "year" });
    expect(await generateStatementsAction("nope", year(last))).toEqual({ status: "invalid", reason: "id" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
