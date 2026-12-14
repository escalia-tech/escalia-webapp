import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import BuildingDetailPage from "@/app/[locale]/(app)/buildings/[id]/page";
import BuildingsPage from "@/app/[locale]/(app)/buildings/page";

vi.mock("@/features/portfolio/components/buildings-route", () => ({
  BuildingsRoute: ({ rawQuery }: { rawQuery: Record<string, string | string[] | undefined> }) =>
    createElement("p", { "data-route": "portfolio-buildings" }, JSON.stringify(rawQuery)),
  BuildingRoute: ({ id, tab }: { id: string; tab?: string }) =>
    createElement("p", { "data-route": "portfolio-building" }, `${id}:${tab ?? "overview"}`),
}));

describe("building route selection", () => {
  it("always uses the organization-backed portfolio list", async () => {
    const html = renderToStaticMarkup(await BuildingsPage({ searchParams: Promise.resolve({ q: "cedar" }) }));

    expect(html).toContain('data-route="portfolio-buildings"');
    expect(html).toContain("&quot;q&quot;:&quot;cedar&quot;");
    expect(html).not.toContain("demo-fixtures");
  });

  it("always uses the organization-backed portfolio detail and preserves the selected tab", async () => {
    const html = renderToStaticMarkup(
      await BuildingDetailPage({
        params: Promise.resolve({ id: "building-1" }),
        searchParams: Promise.resolve({ tab: "leases" }),
      }),
    );

    expect(html).toContain('data-route="portfolio-building"');
    expect(html).toContain("building-1:leases");
  });
});
