import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchBuildingContracts: vi.fn(),
  fetchContractors: vi.fn(),
  fetchAllBuildings: vi.fn(),
}));

vi.mock("next-intl/server", () => ({
  getLocale: async () => "en-CA",
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/features/contracts/server/contracts.service", () => ({
  fetchBuildingContracts: mocks.fetchBuildingContracts,
  fetchContractors: mocks.fetchContractors,
}));
vi.mock("@/features/portfolio/server/portfolio.service", () => ({ fetchAllBuildings: mocks.fetchAllBuildings }));
vi.mock("@/components/feedback/section-error", () => ({
  SectionError: ({ title }: { title: string }) => createElement("p", {}, `retry:${title}`),
}));
vi.mock("@/features/contracts/components/contracts-manager", () => ({
  ContractsManager: ({ contracts, lookupsAvailable }: { contracts: unknown[]; lookupsAvailable: boolean }) =>
    createElement("div", {}, `contract-count:${contracts.length};lookups:${lookupsAvailable}`),
}));
vi.mock("@/server/auth/sign-in-redirect", () => ({ redirectIfUnauthenticated: vi.fn() }));

import { ContractsSection } from "@/features/contracts/components/contracts-section";

const contractPage = {
  items: [{ id: "contract-1" }],
  costs: { monthlyCents: 12000, contracts: 1 },
};

describe("recurring contracts route resilience", () => {
  beforeEach(() => {
    mocks.fetchBuildingContracts.mockResolvedValue(contractPage);
    mocks.fetchContractors.mockResolvedValue([]);
    mocks.fetchAllBuildings.mockResolvedValue([]);
  });

  it("keeps the contract list visible when supporting lookup requests fail", async () => {
    mocks.fetchContractors.mockRejectedValue(new Error("Contractors unavailable"));
    mocks.fetchAllBuildings.mockRejectedValue(new Error("Building pages unavailable"));

    const html = renderToStaticMarkup(await ContractsSection({ buildingId: "building-1" }));

    expect(html).toContain("contract-count:1;lookups:false");
    expect(html).toContain("retry:fields.contractor");
    expect(html).toContain("retry:edit.buildings");
  });

  it("enables contract management only after every lookup source resolves", async () => {
    mocks.fetchContractors.mockResolvedValue([{ id: "contractor-1", name: "North Star", archived: false }]);
    mocks.fetchAllBuildings.mockResolvedValue([{ id: "building-1", displayName: "Maple House" }]);

    const html = renderToStaticMarkup(await ContractsSection({ buildingId: "building-1" }));

    expect(html).toContain("contract-count:1;lookups:true");
    expect(html).not.toContain("retry:");
  });
});
