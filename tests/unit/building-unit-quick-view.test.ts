import { createElement } from "react";
import { jsx } from "react/jsx-runtime";

import { IntlProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { BuildingView } from "@/features/portfolio/components/building-view";
import { buildingPageSchema } from "@/features/portfolio/schemas/portfolio.schema";

import common from "../../messages/en-CA/common.json";
import portfolio from "../../messages/en-CA/portfolio.json";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
    createElement("a", { href, ...props }, children),
}));
vi.mock("@/components/feedback/section-error", () => ({
  SectionError: ({ title }: { title: string }) => createElement("p", {}, `section-error:${title}`),
}));

const building = buildingPageSchema.parse({
  id: "building-1",
  code: "PLEX-1",
  displayName: "Maple House",
  address: { civicNumber: "12", street: "Maple Street", city: "Montréal", province: "QC", postalCode: "H2X 1Y4" },
  jurisdiction: "CA-QC/montreal",
  timeZone: "America/Toronto",
  codeLocked: true,
  archived: true,
  units: [{ id: "unit-1", label: "4B", archived: true }],
  commonAreas: [],
});

describe("building unit quick view", () => {
  it("adds a contextual preview trigger while retaining the full unit route", () => {
    const html = renderToStaticMarkup(
      jsx(IntlProvider, {
        locale: "en-CA",
        timeZone: "UTC",
        messages: { common, portfolio },
        children: createElement(BuildingView, { building, occupancy: undefined }),
      }),
    );

    expect(html).toContain("Quick view");
    expect(html).toContain('href="/units/unit-1"');
  });

  it("labels an unavailable occupancy source without claiming that the unit is vacant", () => {
    const activeBuilding = buildingPageSchema.parse({
      ...building,
      archived: false,
      units: [{ id: "unit-1", label: "4B", archived: false }],
    });
    const html = renderToStaticMarkup(
      jsx(IntlProvider, {
        locale: "en-CA",
        timeZone: "UTC",
        messages: { common, portfolio },
        children: createElement(BuildingView, { building: activeBuilding, occupancy: undefined }),
      }),
    );

    expect(html).toContain("Occupancy unavailable");
    expect(html).not.toContain(">Vacant<");
  });

  it("shows vacancy when the lease source was available and returned no occupied units", () => {
    const activeBuilding = buildingPageSchema.parse({
      ...building,
      archived: false,
      units: [{ id: "unit-1", label: "4B", archived: false }],
    });
    const html = renderToStaticMarkup(
      jsx(IntlProvider, {
        locale: "en-CA",
        timeZone: "UTC",
        messages: { common, portfolio },
        children: createElement(BuildingView, { building: activeBuilding, occupancy: new Map() }),
      }),
    );

    expect(html).toContain(">Vacant<");
  });

  it("shows a recoverable financial state when unit rents and balances could not be loaded", () => {
    const activeBuilding = buildingPageSchema.parse({
      ...building,
      archived: false,
      units: [{ id: "unit-1", label: "4B", archived: false }],
    });
    const html = renderToStaticMarkup(
      jsx(IntlProvider, {
        locale: "en-CA",
        timeZone: "UTC",
        messages: { common, portfolio },
        children: createElement(BuildingView, {
          building: activeBuilding,
          occupancy: undefined,
          financesUnavailable: true,
        }),
      }),
    );

    expect(html).toContain("section-error:Unit rent and balance");
    expect(html).toContain("Occupancy unavailable");
  });
});
