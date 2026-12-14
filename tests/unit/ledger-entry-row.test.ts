import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LedgerEntryRow } from "@/features/leases/components/ledger-panel";
import type { LedgerEntry } from "@/features/leases/schemas/ledger.schema";

vi.mock("next-intl", () => ({
  useLocale: () => "en-CA",
  useTranslations: () => (key: string) => key,
  useFormatter: () => ({ number: (value: number) => `$${value}` }),
}));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/leases/server/ledger.actions", () => ({
  reverseEntryAction: vi.fn(),
  addEntryAction: vi.fn(),
  preparePaymentAttemptAction: vi.fn(),
  recordPaymentAction: vi.fn(),
}));

const entry: LedgerEntry = {
  id: "0197a000-0000-7000-8000-000000000002",
  type: "RENT_CHARGE",
  effectiveOn: "2027-01-01",
  postedAt: "2027-01-01T12:00:00Z",
  description: { fr: "Loyer", en: "Rent" },
  chargeCents: 100_000,
  paymentCents: 0,
  balanceCents: 100_000,
  reversed: false,
  openCents: 100_000,
};

describe("lease ledger correction action", () => {
  it("keeps the correction action in the compact row and mounts no inline reason form", () => {
    const html = renderToStaticMarkup(createElement(LedgerEntryRow, { leaseId: "lease-1", entry, onDone: vi.fn() }));

    expect(html).toContain(">correct</button>");
    expect(html).toContain("max-sm:grid");
    expect(html).not.toContain('name="reason"');
  });
});
