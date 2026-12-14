import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LeaseRenewalSection } from "@/features/leases/components/lease-renewal-section";

vi.mock("@/components/feedback/section-error", () => ({
  SectionError: ({ title }: { title: string }) => createElement("p", {}, `retry:${title}`),
}));
vi.mock("@/features/leases/components/renewal-notice-panel", () => ({
  RenewalNoticePanel: ({ calculations }: { calculations: unknown[] }) =>
    createElement("p", {}, `notice-panel:calculations=${calculations.length}`),
}));

describe("landlord renewal section", () => {
  const common = {
    leaseId: "lease-1",
    currentRentCents: 100_000,
    noticeTitle: "Notice of modification of the lease",
    calculationTitle: "Saved calculation",
  };

  it("shows a retry state instead of hiding a failed notice read", () => {
    const html = renderToStaticMarkup(
      createElement(LeaseRenewalSection, {
        ...common,
        notices: { ok: false },
        calculations: { ok: true, value: [] },
      }),
    );

    expect(html).toContain("retry:Notice of modification of the lease");
    expect(html).not.toContain("notice-panel");
  });

  it("shows a retry state when saved calculations are unavailable", () => {
    const html = renderToStaticMarkup(
      createElement(LeaseRenewalSection, {
        ...common,
        notices: { ok: true, value: [] },
        calculations: { ok: false },
      }),
    );

    expect(html).toContain("notice-panel:calculations=0");
    expect(html).toContain("retry:Saved calculation");
  });

  it("renders the notice panel normally when no calculation read is needed", () => {
    const html = renderToStaticMarkup(
      createElement(LeaseRenewalSection, {
        ...common,
        notices: { ok: true, value: [] },
        calculations: undefined,
      }),
    );

    expect(html).toContain("notice-panel:calculations=0");
    expect(html).not.toContain("retry:");
  });
});
