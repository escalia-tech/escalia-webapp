import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RentCalculatorSection } from "@/features/leases/components/rent-calculator-section";

const services = vi.hoisted(() => ({ fetchBuilding: vi.fn(), fetchUnitFinances: vi.fn() }));
vi.mock("@/features/portfolio/server/portfolio.service", () => services);
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en-CA",
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/components/feedback/section-error", () => ({
  SectionError: ({ title }: { title: string }) => createElement("p", {}, `retry:${title}`),
}));
vi.mock("@/features/leases/components/rent-calculator-form", () => ({
  RentCalculatorForm: () => createElement("p", {}, "calculator-form"),
}));

const building = {
  id: "building-1",
  units: [{ id: "unit-1", label: "4B", archived: false }],
};

describe("rent calculator section", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    services.fetchBuilding.mockResolvedValue(building);
    services.fetchUnitFinances.mockResolvedValue({ leasesAvailable: true, items: [] });
  });

  it("does not default units to vacant when the BFF says lease data is unavailable", async () => {
    services.fetchUnitFinances.mockResolvedValueOnce({ leasesAvailable: false, items: [] });

    const html = renderToStaticMarkup(await RentCalculatorSection({ buildingId: building.id }));

    expect(html).toContain("retry:unitDataUnavailable");
    expect(html).not.toContain("calculator-form");
  });

  it("shows recovery when unit financials cannot be read", async () => {
    services.fetchUnitFinances.mockRejectedValueOnce(new Error("BFF unavailable"));

    const html = renderToStaticMarkup(await RentCalculatorSection({ buildingId: building.id }));

    expect(html).toContain("retry:unitDataUnavailable");
    expect(html).not.toContain("calculator-form");
  });

  it("keeps a valid calculator when building and lease data are available", async () => {
    const html = renderToStaticMarkup(await RentCalculatorSection({ buildingId: building.id }));

    expect(html).toContain("calculator-form");
    expect(html).not.toContain("retry:");
  });
});
