import { describe, expect, it, vi } from "vitest";

import { anonymizedTotalsSchema } from "@/features/leases/schemas/anonymized-totals.schema";

const store = { toString: () => "ESCALIA_SESSION=abc", get: () => undefined };
vi.mock("next/headers", () => ({ cookies: async () => store }));
vi.mock("@/server/config/env", () => ({ getServerEnv: () => ({ bffBaseUrl: "http://bff.test" }) }));

const BUILDING = "0197a000-0000-7000-8000-0000000000b1";
const YEAR = {
  year: 2027,
  leases: 1,
  rentDue: { amountCents: 1860000, currency: "CAD" },
  rentReceived: { amountCents: 1860000, currency: "CAD" },
};
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("the anonymized leases of a building, as yearly totals (FR-PRIV-01 BR-6)", () => {
  it("reads the years and refuses a row that is not a total", () => {
    expect(anonymizedTotalsSchema.parse({ years: [YEAR] }).years[0]?.leases).toBe(1);
    expect(anonymizedTotalsSchema.parse({ years: [] }).years).toEqual([]);
    expect(anonymizedTotalsSchema.safeParse({ years: [{ year: 2027, tenant: "x" }] }).success).toBe(false);
  });

  it("asks the BFF for the building's totals, and gives null when it cannot", async () => {
    const { fetchAnonymizedTotals } = await import("@/features/leases/server/anonymized-totals.service");
    const ok = answer(200, { years: [YEAR] });
    vi.stubGlobal("fetch", ok);
    expect(await fetchAnonymizedTotals(BUILDING, "fr-CA")).toEqual({ years: [YEAR] });
    expect(String((ok.mock.calls[0] as unknown[] | undefined)?.[0])).toContain(
      `/pages/buildings/${BUILDING}/anonymized-totals`,
    );
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await fetchAnonymizedTotals(BUILDING, "fr-CA")).toBeNull();
  });
});
