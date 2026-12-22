import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", () => ({
  getLocale: async () => "fr-CA",
  getTranslations:
    async (namespace: string) => (key: string, values?: { days?: number; due?: string; paid?: string }) => {
      if (namespace === "payments") return key;
      const labels: Record<string, string> = {
        title: "Loyers des 12 derniers mois",
        description: "États mensuels des loyers",
        caption: "Loyers par logement et par mois",
        unit: "Logement",
        empty: "Aucun logement dans cet immeuble.",
        "status.PAID": "Payé",
        "status.PARTIAL": "Partiel",
        "status.UNPAID": "Impayé",
        "status.NO_LEASE": "Sans bail",
        "status.UNAVAILABLE": "Indisponible",
        "status.PAID_LATE": `Payé en retard (+${values?.days} j)`,
        detail: `Dû le ${values?.due} · payé le ${values?.paid}`,
      };
      return labels[key] ?? key;
    },
}));
vi.mock("@/features/payments/server/payments.service", () => ({
  fetchLoyers: async () => ({
    months: ["2026-11"],
    unavailable: [],
    units: [
      {
        unitId: "unit-1",
        label: "1",
        cells: ["PAID", "PARTIAL", "UNPAID", "NO_LEASE", "PAID_LATE"],
        late: [null, null, null, null, { dueOn: "2026-11-01", paidOn: "2026-11-06", lateDays: 5 }],
      },
    ],
  }),
}));
vi.mock("@/lib/dates", () => ({ formatCalendarDate: (date: string) => date }));
vi.mock("@/lib/format", () => ({ formatMonth: () => "novembre 2026" }));
vi.mock("@/server/auth/sign-in-redirect", () => ({ redirectIfUnauthenticated: vi.fn() }));
vi.mock("@/server/bff-pages/failure", () => ({ failureState: () => "unavailable" }));

describe("FR-LEDG-06 AC-5: the Loyers grid exposes each state as text", () => {
  it("renders paid, partial, unpaid, no-lease and late details as readable labels", async () => {
    const { LoyersSection } = await import("@/features/payments/components/loyers-section");
    const markup = renderToStaticMarkup(await LoyersSection({ buildingId: "building-1" }));

    expect(markup).toContain("Payé");
    expect(markup).toContain("Partiel");
    expect(markup).toContain("Impayé");
    expect(markup).toContain("Sans bail");
    expect(markup).toContain("Payé en retard (+5 j)");
    expect(markup).toContain("Dû le 2026-11-01 · payé le 2026-11-06");
  });
});
