import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NoticesSection } from "@/features/notices/components/notices-section";

const fetchBuildingNotices = vi.hoisted(() => vi.fn());
vi.mock("@/features/notices/server/notices.service", () => ({ fetchBuildingNotices }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en-CA",
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/components/feedback/section-error", () => ({
  SectionError: ({ title }: { title: string }) => createElement("p", {}, `retry:${title}`),
}));
vi.mock("@/features/notices/components/notices-panel", () => ({
  NoticesPanel: ({ notices }: { notices: unknown[] }) => createElement("p", {}, `notices:${notices.length}`),
}));

describe("building notices section", () => {
  beforeEach(() => vi.clearAllMocks());

  it("offers recovery when building notices cannot be read", async () => {
    fetchBuildingNotices.mockRejectedValueOnce(new Error("BFF unavailable"));

    const html = renderToStaticMarkup(await NoticesSection({ buildingId: "building-1", units: [] }));

    expect(html).toContain("retry:title");
  });

  it("renders a valid empty notice list instead of an error", async () => {
    fetchBuildingNotices.mockResolvedValueOnce([]);

    const html = renderToStaticMarkup(await NoticesSection({ buildingId: "building-1", units: [] }));

    expect(html).toContain("notices:0");
    expect(html).not.toContain("retry:");
  });
});
