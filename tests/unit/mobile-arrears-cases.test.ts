import { createElement } from "react";
import { jsx } from "react/jsx-runtime";

import { IntlProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ArrearsCases } from "@/features/arrears/components/arrears-cases";
import type { ArrearsCase } from "@/features/arrears/schemas/arrears.schema";

import common from "../../messages/en-CA/common.json";
import payments from "../../messages/en-CA/payments.json";
import rules from "../../messages/en-CA/rules.json";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
    createElement("a", { href, ...props }, children),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/features/arrears/server/arrears.actions", () => ({
  pauseArrearsCaseAction: vi.fn(),
  resumeArrearsCaseAction: vi.fn(),
  updateArrearsThresholdAction: vi.fn(),
}));

const arrears = {
  id: "case-1",
  leaseId: "lease-1",
  unitLabel: "4B",
  tenantNames: ["Alex Roy"],
  state: "OPEN",
  openedOn: "2026-12-01",
  oldestDueOn: "2026-12-01",
  daysLate: 13,
  amountAtOpen: { amountCents: 125000, currency: "CAD" },
  amountDue: { amountCents: 130000, currency: "CAD" },
  overThreeWeeks: false,
} satisfies ArrearsCase;

describe("mobile arrears queue", () => {
  it("keeps the desktop table and exposes the same case actions as phone cards", () => {
    const html = renderToStaticMarkup(
      jsx(IntlProvider, {
        locale: "en-CA",
        timeZone: "UTC",
        messages: { common, payments, rules },
        children: createElement(ArrearsCases, { cases: [arrears], settings: null }),
      }),
    );

    expect(html).toContain("hidden sm:block");
    expect(html).toContain("sm:hidden");
    expect(html).toContain("$1,300.00");
    expect(html).toContain('href="/leases/lease-1"');
    expect(html).toContain('href="/payments/arrears/case-1?kind=plan"');
    expect(html).toContain('href="/payments/arrears/case-1?kind=demand"');
    expect(html).toContain("Pause");
  });
});
