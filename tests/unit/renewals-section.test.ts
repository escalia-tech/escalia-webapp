import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RenewalsSection } from "@/features/leases/components/renewals-section";

const fetchRenewalCalendar = vi.hoisted(() => vi.fn());
vi.mock("@/features/arrears/server/renewals.service", () => ({ fetchRenewalCalendar }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en-CA",
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/components/feedback/section-error", () => ({
  SectionError: ({ title }: { title: string }) => createElement("p", {}, `retry:${title}`),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => createElement("a", { href }, children),
}));

describe("renewal calendar section", () => {
  beforeEach(() => vi.clearAllMocks());

  it("offers retry when the legal renewal calendar cannot be read", async () => {
    fetchRenewalCalendar.mockRejectedValueOnce(new Error("BFF unavailable"));

    const html = renderToStaticMarkup(await RenewalsSection());

    expect(html).toContain("retry:title");
  });

  it("stays out of the page when the calendar loads with no upcoming renewals", async () => {
    fetchRenewalCalendar.mockResolvedValueOnce({ items: [] });

    const html = await RenewalsSection();

    expect(html).toBeNull();
  });
});
