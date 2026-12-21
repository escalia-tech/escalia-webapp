import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LeaseMoveOutSection } from "@/features/move-out/components/lease-move-out-section";

vi.mock("@/components/feedback/section-error", () => ({
  SectionError: ({ title }: { title: string }) => createElement("p", {}, `retry:${title}`),
}));
vi.mock("@/features/move-out/components/lease-move-out", () => ({
  LeaseMoveOutPanel: ({ today, creditCents }: { today: string; creditCents?: number }) =>
    createElement("p", {}, `panel:${today}:credit:${creditCents ?? "none"}`),
}));

describe("landlord lease move-out section", () => {
  it("shows a retry state when the BFF read fails", () => {
    const html = renderToStaticMarkup(
      createElement(LeaseMoveOutSection, {
        loaded: { ok: false },
        today: "2026-12-14",
        title: "Move-out checklist",
      }),
    );

    expect(html).toContain("retry:Move-out checklist");
  });

  it("stays empty when the BFF reports that no move-out exists", () => {
    const html = renderToStaticMarkup(
      createElement(LeaseMoveOutSection, {
        loaded: { ok: true, value: undefined },
        today: "2026-12-14",
        title: "Move-out checklist",
      }),
    );

    expect(html).toBe("");
  });

  it("renders the move-out panel when a checklist exists", () => {
    const html = renderToStaticMarkup(
      createElement(LeaseMoveOutSection, {
        loaded: {
          ok: true,
          value: {
            leaseId: "lease-1",
            cause: "END_OF_LEASE",
            dates: {
              opensOn: "2026-12-01",
              endDate: "2026-12-31",
              readOnlyFrom: "2027-01-01",
              accessUntil: "2028-01-01",
            },
            opened: true,
            keys: null,
            people: [],
          },
        },
        today: "2026-12-14",
        title: "Move-out checklist",
      }),
    );

    expect(html).toContain("panel:2026-12-14:credit:none");
  });

  it("passes the current ledger credit to the move-out panel", () => {
    const html = renderToStaticMarkup(
      createElement(LeaseMoveOutSection, {
        loaded: {
          ok: true,
          value: {
            leaseId: "lease-1",
            cause: "END_OF_LEASE",
            dates: {
              opensOn: "2026-12-01",
              endDate: "2026-12-31",
              readOnlyFrom: "2027-01-01",
              accessUntil: "2028-01-01",
            },
            opened: true,
            keys: null,
            people: [],
          },
        },
        today: "2026-12-14",
        title: "Move-out checklist",
        creditCents: 12_500,
      }),
    );

    expect(html).toContain("panel:2026-12-14:credit:12500");
  });
});
