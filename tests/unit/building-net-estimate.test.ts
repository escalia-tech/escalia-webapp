import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchOverview, fetchBuildingContracts } = vi.hoisted(() => ({
  fetchOverview: vi.fn(),
  fetchBuildingContracts: vi.fn(),
}));

vi.mock("next-intl/server", () => ({
  getLocale: async () => "fr-CA",
  getTranslations: async (namespace: string) => {
    const labels: Record<string, string> = {
      title: "Finances du mois",
      month: "Mois de référence : {month}",
      empty: "Le suivi des loyers commence après la confirmation des baux.",
      "rent.title": "Loyers du mois",
      "rent.charged": "Facturé",
      "rent.received": "Reçu",
      "rent.gap": "Écart",
      "rent.info": "Facturé et reçu",
      "late.title": "Retards",
      "late.units": "Aucun bail en retard",
      "credit.title": "Crédits détenus",
      "occupation.title": "Occupation",
      "occupation.rented": "Logements loués",
      "occupation.vacant": "Logements vacants",
      "occupation.ending": "Baux qui se terminent",
      "latest.title": "Derniers retards",
      "latest.none": "Aucun retard",
      "recurring.title": "Contrats récurrents",
      "recurring.monthlyCost": "Coût mensuel estimé",
      "recurring.netEstimate": "Estimation nette",
      "recurring.note": "Estimation : loyers reçus moins coût des contrats.",
    };
    return (key: string) => (namespace === "payments.overview" ? (labels[key] ?? key) : key);
  },
}));
vi.mock("@/features/contracts/server/contracts.service", () => ({ fetchBuildingContracts }));
vi.mock("@/features/payments/server/payments.service", () => ({ fetchOverview }));
vi.mock("@/components/shared/info-tooltip", () => ({ InfoTooltip: () => null }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@/lib/format", () => ({
  formatMoney: (cents: number) => `${cents} cents`,
  formatMonth: () => "novembre 2026",
}));
vi.mock("@/server/auth/sign-in-redirect", () => ({ redirectIfUnauthenticated: vi.fn() }));
vi.mock("@/server/bff-pages/failure", () => ({ failureState: () => "unavailable" }));

const overview = (rent: { chargedCents: number; receivedCents: number; gapCents: number } | null) => ({
  month: "2026-11",
  rent,
  late: { units: 0, totalCents: 0, longestDays: 0 },
  creditCents: 0,
  occupation: { rented: 1, vacant: 0, endingWithinSixMonths: 0 },
  latest: [],
  unavailable: [],
});

beforeEach(() => {
  fetchOverview.mockResolvedValue(overview({ chargedCents: 150_000, receivedCents: 100_000, gapCents: 50_000 }));
  fetchBuildingContracts.mockResolvedValue({ items: [], costs: { monthlyCents: 30_000, contracts: 1 } });
});

describe("FR-PORT-01 building overview finance cards", () => {
  it("FR-PORT-01 AC-15: subtracts recurring monthly costs from rent received and labels the result as an estimate", async () => {
    const { OverviewSection } = await import("@/features/payments/components/overview-section");
    const html = renderToStaticMarkup(await OverviewSection({ buildingId: "building-1" }));

    expect(html).toContain("Coût mensuel estimé");
    expect(html).toContain("30000 cents");
    expect(html).toContain("Estimation nette");
    expect(html).toContain("70000 cents");
    expect(html).toContain("Estimation : loyers reçus moins coût des contrats.");
  });

  it("FR-PORT-01 AC-16: keeps the rent empty state and avoids a zero estimate until rent tracking starts", async () => {
    fetchOverview.mockResolvedValue(overview(null));
    const { OverviewSection } = await import("@/features/payments/components/overview-section");
    const html = renderToStaticMarkup(await OverviewSection({ buildingId: "building-1" }));

    expect(html).toContain("Le suivi des loyers commence après la confirmation des baux.");
    expect(html).toMatch(
      /Estimation nette<\/dt><dd[^>]*>Le suivi des loyers commence après la confirmation des baux\./,
    );
  });
});
