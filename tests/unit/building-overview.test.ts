import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  BUILDING_OVERVIEW_ORDER,
  BuildingOverviewSections,
} from "@/features/portfolio/components/building-overview-sections";

describe("building overview hierarchy", () => {
  it("puts due maintenance and notices before finance and payment settings", () => {
    const html = renderToStaticMarkup(
      createElement(BuildingOverviewSections, {
        sections: {
          maintenance: createElement("p", {}, "maintenance"),
          notices: createElement("p", {}, "notices"),
          finances: createElement("p", {}, "finances"),
          paymentSettings: createElement("p", {}, "payment-settings"),
        },
      }),
    );

    expect(BUILDING_OVERVIEW_ORDER).toEqual(["maintenance", "notices", "finances", "paymentSettings"]);
    expect(html.indexOf("maintenance")).toBeLessThan(html.indexOf("notices"));
    expect(html.indexOf("notices")).toBeLessThan(html.indexOf("finances"));
    expect(html.indexOf("finances")).toBeLessThan(html.indexOf("payment-settings"));
  });
});
