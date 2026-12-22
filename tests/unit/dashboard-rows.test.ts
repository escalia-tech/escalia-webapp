import { type AnchorHTMLAttributes, createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { RealMetrics } from "@/features/dashboard/components/real-metrics";
import type { RealFigures } from "@/features/dashboard/lib/dashboard-view";

vi.mock("next-intl/server", () => ({
  getLocale: async () => "en-CA",
  getTranslations: async () => (key: string, values?: { owed?: string }) =>
    key === "arrears.description" ? `${key}:${values?.owed}` : key,
}));
vi.mock("next-intl", () => ({
  useLocale: () => "en-CA",
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: AnchorHTMLAttributes<HTMLAnchorElement>) => createElement("a", props),
}));

const real: RealFigures = {
  occupancy: null,
  collectionPercent: null,
  arrears: {
    ageing: { currentCents: 0, days1to7Cents: 0, days8to21Cents: 0, days22PlusCents: 0 },
    receivableCents: 0,
    creditCents: 0,
    ledgersMissing: true,
  },
  endingSoon: {
    within60: 2,
    within90: 2,
    next: [
      { leaseId: "lease-id", buildingName: "Maple", unitLabel: "101", endDate: "2027-01-31", daysLeft: 8 },
      { buildingName: "Maple", unitLabel: "102", endDate: "2027-02-01", daysLeft: 9 },
    ],
  },
  waiting: null,
  vacantUnits: [
    { unitId: "unit-id", buildingName: "Cedar", unitLabel: "201", daysVacant: 3, lastRentCents: 100_000 },
    { buildingName: "Cedar", unitLabel: "202" },
  ],
  rent: null,
};

async function renderRows() {
  const html = renderToStaticMarkup(await RealMetrics({ real }));
  return [...html.matchAll(/<tr\b[^>]*>.*?<\/tr>/g)].map(([row]) => row);
}

describe("dashboard detail rows", () => {
  it("FR-DASH-01 AC-3: exposes the 1-to-7 and 22-plus arrears buckets and total owed", async () => {
    const html = renderToStaticMarkup(
      await RealMetrics({
        real: {
          ...real,
          arrears: {
            ageing: { currentCents: 0, days1to7Cents: 50_000, days8to21Cents: 0, days22PlusCents: 30_000 },
            receivableCents: 80_000,
            creditCents: 0,
            ledgersMissing: false,
          },
        },
      }),
    );

    expect(html).toContain("500");
    expect(html).toContain("300");
    expect(html).toContain("800");
  });

  it.each([
    ["Maple, 101", "/leases/lease-id", "ending.days"],
    ["Cedar, 201", "/units/unit-id", "vacant.daysValue"],
  ])("gives %s one native link covering the row", async (label, href, otherCell) => {
    const row = (await renderRows()).find((entry) => entry.includes(label));
    expect(row).toMatch(/<tr\b[^>]*class="[^"]*\brelative\b/);
    expect(row?.match(/<a\b/g)).toHaveLength(1);
    expect(row).toContain(`href="${href}"`);
    expect(row).toContain("after:inset-0");
    expect(row).toContain(`>${label}</a></td><td `);
    expect(row).toContain(`>${otherCell}</td>`);
    expect(row).not.toMatch(/ (?:tabindex|role)="/i);
  });

  it.each(["Maple, 102", "Cedar, 202"])("keeps %s as plain text when there is no destination", async (label) => {
    const row = (await renderRows()).find((entry) => entry.includes(label));
    expect(row).toContain(`>${label}</td>`);
    expect(row).not.toMatch(/<a\b| (?:tabindex|role)="/i);
  });

  it("shows lease-end and vacancy details as compact mobile cards while preserving desktop tables", async () => {
    const html = renderToStaticMarkup(await RealMetrics({ real }));

    expect(html).toContain('aria-label="ending.title"');
    expect(html).toContain('aria-label="vacant.title"');
    expect(html).toContain("sm:hidden");
    expect(html).toContain("hidden sm:block");
    expect(html.match(/href="\/leases\/lease-id"/g)).toHaveLength(2);
    expect(html.match(/href="\/units\/unit-id"/g)).toHaveLength(2);
    expect(html).toContain("ending.in");
    expect(html).toContain("vacant.days");
    expect(html).toContain("vacant.lastRent");
  });
});
