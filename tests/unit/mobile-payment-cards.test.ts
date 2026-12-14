import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { MobilePaymentCards } from "@/features/payments/components/mobile-payment-cards";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => createElement("a", { href, ...props }),
}));

describe("mobile landlord payment cards", () => {
  it("shows labeled payment facts and a thumb-sized lease link in the phone layout", () => {
    const html = renderToStaticMarkup(
      createElement(MobilePaymentCards, {
        label: "Balances",
        items: [
          {
            key: "lease-1",
            title: "6-plex · 2",
            href: "/leases/lease-1",
            openLabel: "Open lease for unit 2",
            fields: [
              { label: "Tenants", value: "Ana" },
              { label: "Balance", value: "$1,250.00" },
            ],
          },
        ],
      }),
    );

    expect(html).toContain('aria-label="Balances"');
    expect(html).toContain("sm:hidden");
    expect(html).toContain('href="/leases/lease-1"');
    expect(html).toContain('aria-label="Open lease for unit 2"');
    expect(html).toContain("min-h-11");
    expect(html).toContain("Tenants");
    expect(html).toContain("Ana");
    expect(html).toContain("$1,250.00");
  });

  it("renders month totals and does not require a link when the row has no destination", () => {
    const html = renderToStaticMarkup(
      createElement(MobilePaymentCards, {
        label: "November 2026",
        items: [{ key: "total", title: "Total", fields: [{ label: "Charged", value: "$1,250.00" }] }],
      }),
    );

    expect(html).toContain("November 2026");
    expect(html).toContain(">Total</h3>");
    expect(html).toContain("Charged");
    expect(html).not.toMatch(/<a(?:\s|>)/);
  });
});
