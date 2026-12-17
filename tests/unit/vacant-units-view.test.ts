import { type AnchorHTMLAttributes, createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { VacantUnitsView } from "@/features/dashboard/components/vacant-units-view";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, number>) => (values ? `${key}:${values.count}` : key),
  useFormatter: () => ({ number: (value: number) => `$${value}` }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: AnchorHTMLAttributes<HTMLAnchorElement>) => createElement("a", props),
}));

describe("vacant units view", () => {
  it("offers a building filter and direct listing-management actions for each unit", () => {
    const html = renderToStaticMarkup(
      createElement(VacantUnitsView, {
        units: [
          { unitId: "unit-a", buildingName: "Cedar", unitLabel: "201", daysVacant: 12, lastRentCents: 100_000 },
          { unitId: "unit-b", buildingName: "Maple", unitLabel: "3", daysVacant: null, lastRentCents: null },
        ],
      }),
    );

    expect(html).toContain('id="vacant-building"');
    expect(html).toContain('<option value="Cedar">Cedar</option>');
    expect(html).toContain('href="/units/unit-a?tab=listing"');
    expect(html).toContain('href="/units/unit-b?tab=listing"');
    expect(html).toContain("lastRent");
  });
});
