import { describe, expect, it, vi } from "vitest";

import {
  NOTE_MAX,
  parseNote,
  parsePeriod,
  rentalRecordSchema,
  withinGraceShare,
} from "@/features/rental-record/schemas/rental-record.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
const env = { bffBaseUrl: "http://bff.test" as string | undefined };
vi.mock("@/server/config/env", () => ({ getServerEnv: () => env }));

const LEASE = "0197a000-0000-7000-8000-000000000001";
const RECORD = {
  period: "LAST_12",
  tracked: 12,
  onTimeOrWithin5: 11,
  leases: [
    {
      leaseId: LEASE,
      city: "Montréal",
      postalPrefix: "H2S",
      startMonth: "2026-01",
      months: [{ month: "2026-12", status: "LATE_1_5", dueOn: "2026-12-01", receivedOn: "2026-12-03" }],
    },
  ],
};

describe("rental record (FR-TEN-05)", () => {
  it("reads the period from the address, LAST_12 by default", () => {
    expect(parsePeriod("ALL")).toBe("ALL");
    expect(parsePeriod(["LAST_24", "ALL"])).toBe("LAST_24");
    expect(parsePeriod("EVERYTHING")).toBe("LAST_12");
    expect(parsePeriod(undefined)).toBe("LAST_12");
  });

  it("BR-4: a note is trimmed, blank removes it, and 200 characters is the limit", () => {
    expect(parseNote(LEASE, "2026-12", "  Délai de la banque ")).toEqual({
      ok: true,
      body: { leaseId: LEASE, month: "2026-12", note: "Délai de la banque" },
    });
    expect(parseNote(LEASE, "2026-12", "   ")).toEqual({
      ok: true,
      body: { leaseId: LEASE, month: "2026-12", note: null },
    });
    expect(parseNote(LEASE, "2026-12", "x".repeat(NOTE_MAX + 1))).toEqual({ ok: false, reason: "long" });
    expect(parseNote(LEASE, "2026-13", "x")).toEqual({ ok: false, reason: "month" });
    expect(parseNote("x", "2026-12", "x")).toEqual({ ok: false, reason: "id" });
  });

  it("AC-1: the summary share, and none when no month is tracked", () => {
    expect(withinGraceShare({ tracked: 12, onTimeOrWithin5: 11 })).toBe(92);
    expect(withinGraceShare({ tracked: 0, onTimeOrWithin5: 0 })).toBeNull();
    expect(rentalRecordSchema.parse(RECORD).leases[0]?.months[0]?.status).toBe("LATE_1_5");
  });

  it("reads the caller's record for a period and sends a note, then refreshes the page", async () => {
    const { fetchRentalRecord } = await import("@/features/rental-record/server/rental-record.service");
    const { annotateMonthAction } = await import("@/features/rental-record/server/rental-record.actions");
    const fetcher = vi.fn(async (_url: URL | string) => new Response(JSON.stringify(RECORD), { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    expect((await fetchRentalRecord("LAST_24", "fr-CA")).tracked).toBe(12);
    expect(String(fetcher.mock.calls[0]?.[0])).toContain("/pages/my-rental-record?period=LAST_24");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 204 })),
    );
    expect(await annotateMonthAction(LEASE, "2026-12", "Délai")).toEqual({ status: "done" });
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/tenant/record", "page");
    revalidatePath.mockClear();
    expect(await annotateMonthAction(LEASE, "2026-12", "x".repeat(201))).toEqual({
      status: "invalid",
      reason: "long",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("BR-5, AC-8: the PDF is asked with the period and the rent only when ticked, never cached", async () => {
    const { fetchRentalRecordPdf } = await import("@/features/rental-record/server/rental-record.pdf");
    const fetcher = vi.fn<typeof fetch>(async () => new Response("%PDF", { status: 200 }));
    const answer = await fetchRentalRecordPdf(new URLSearchParams("period=ALL&includeRent=on"), fetcher);
    expect(answer.status).toBe(200);
    expect(answer.headers.get("cache-control")).toBe("no-store");
    expect(answer.headers.get("content-disposition")).toContain("attachment");
    expect(String(fetcher.mock.calls[0]?.[0])).toBe(
      "http://bff.test/pages/my-rental-record/pdf?period=ALL&includeRent=true",
    );
    await fetchRentalRecordPdf(new URLSearchParams("period=bad"), fetcher);
    expect(String(fetcher.mock.calls[1]?.[0])).toContain("period=LAST_12&includeRent=false");
    const refused = vi.fn(async () => new Response(null, { status: 500 }));
    expect((await fetchRentalRecordPdf(new URLSearchParams(), refused)).status).toBe(502);
    env.bffBaseUrl = undefined;
    expect((await fetchRentalRecordPdf(new URLSearchParams(), fetcher)).status).toBe(404);
    env.bffBaseUrl = "http://bff.test";
  });
});
