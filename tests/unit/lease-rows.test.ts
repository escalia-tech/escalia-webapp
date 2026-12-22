import { type AnchorHTMLAttributes, createElement } from "react";
import { jsx } from "react/jsx-runtime";

import { IntlProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LeaseRows } from "@/features/leases/components/lease-rows";
import type { LeasesByBuilding } from "@/features/leases/schemas/leases.schema";

import leasesEn from "../../messages/en-CA/leases.json";
import leasesFr from "../../messages/fr-CA/leases.json";

vi.mock("@/i18n/navigation", () => ({
  Link: (props: AnchorHTMLAttributes<HTMLAnchorElement>) => createElement("a", props),
}));

const lease: LeasesByBuilding[number]["leases"][number] = {
  id: "lease-1",
  unitId: "unit-1",
  unitLabel: "101",
  status: "ACTIVE",
  tenants: ["Jordan Lee"],
};

function render(money?: Map<string, { balanceCents: number | null | undefined; daysLate: number | null | undefined }>) {
  return renderToStaticMarkup(
    jsx(IntlProvider, {
      locale: "en-CA",
      timeZone: "UTC",
      messages: { leases: leasesEn },
      children: jsx(LeaseRows, { leases: [lease], money }),
    }),
  );
}

describe("lease list balance display", () => {
  it("shows a known zero balance instead of treating zero as missing", () => {
    const html = render(new Map([[lease.id, { balanceCents: 0, daysLate: 0 }]]));

    expect(html).toContain("Balance $0.00");
  });

  it("labels an unavailable balance when the payment source returned no amount", () => {
    const html = render(new Map([[lease.id, { balanceCents: null, daysLate: null }]]));

    expect(html).toContain("Balance unavailable");
  });

  it("does not invent a balance when the list has no payment data", () => {
    const html = render();

    expect(html).not.toContain("Balance");
  });

  it("FR-PORT-02 AC-9: labels a recorded imported lease as imported and awaiting confirmation", () => {
    const recorded = { ...lease, status: "RECORDED" as const };
    const html = renderToStaticMarkup(
      jsx(IntlProvider, {
        locale: "fr-CA",
        timeZone: "UTC",
        messages: { leases: leasesFr },
        children: jsx(LeaseRows, { leases: [recorded] }),
      }),
    );

    expect(html).toContain("Importé, à confirmer");
  });
});
