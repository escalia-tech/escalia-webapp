import { type AnchorHTMLAttributes, createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { TenantLeaseRoute } from "@/features/leases/components/tenant-route";

const lease = {
  leaseId: "lease-1",
  unitId: "unit-1",
  role: "TENANT" as const,
  status: "SIGNED" as const,
  access: "ACTIVE" as const,
};

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key, useLocale: () => "en-CA" }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en-CA",
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) => createElement("a", { href, ...props }),
  redirect: vi.fn(),
}));
vi.mock("@/components/legal/rights-link", () => ({
  RightsLink: () => createElement("a", { href: "/rights" }, "Rights"),
}));
vi.mock("@/components/feedback/section-error", () => ({
  SectionError: ({ title }: { title: string }) => createElement("p", {}, title),
}));
vi.mock("@/features/leases/server/leases.service", () => ({
  fetchTenantLease: async () => lease,
  fetchTenantHome: async () => ({ unitLabel: "2", street: "10 Main", city: "Montréal" }),
  fetchTenantLanguage: async () => null,
  fetchTenantLeases: async () => [],
  fetchTenantSigning: async () => null,
}));
vi.mock("@/features/leases/server/bylaws.service", () => ({
  fetchTenantAnnexes: async () => null,
  fetchTenantDocuments: async () => null,
}));
vi.mock("@/features/leases/server/ledger.service", () => ({ fetchTenantLedger: async () => null }));
vi.mock("@/features/leases/server/messages.service", () => ({ fetchMessageThread: async () => undefined }));
vi.mock("@/features/leases/server/receipts.service", () => ({
  fetchTenantReceipts: async () => null,
  fetchTenantStatements: async () => null,
}));
vi.mock("@/features/leases/server/rent-split.service", () => ({ fetchRentSplit: async () => null }));
vi.mock("@/features/leases/server/schedule.service", () => ({ fetchTenantSchedule: async () => null }));
vi.mock("@/features/leases/server/signing.service", () => ({ fetchTenantSigning: async () => null }));
vi.mock("@/features/move-out/server/move-out.service", () => ({ fetchTenantMoveOut: async () => undefined }));
vi.mock("@/features/notices/server/notices.service", () => ({ fetchTenantNotices: async () => null }));
vi.mock("@/features/payment-methods/server/payment-methods.service", () => ({
  fetchTenantPaymentMethod: async () => null,
}));
vi.mock("@/features/rent-payments/server/rent-payments.service", () => ({
  fetchTenantRent: async () => null,
  fetchTenantPaymentPlanProgress: async () => null,
}));
vi.mock("@/features/showings/server/showings.service", () => ({ fetchEntryNotices: async () => null }));
vi.mock("@/features/leases/components/tenant-home", () => ({
  TenantHome: () => createElement("p", {}, "tenant-home-content"),
}));

describe("tenant lease view navigation", () => {
  it("places lease tabs before the shared action panels so views stay easy to reach", async () => {
    const html = renderToStaticMarkup(await TenantLeaseRoute({ id: lease.leaseId }));
    const tabs = html.indexOf('aria-label="tenant.views"');
    const actions = html.indexOf('aria-label="tenant.todo"');
    const content = html.indexOf("tenant-home-content");

    expect(tabs).toBeGreaterThan(-1);
    expect(actions).toBeGreaterThan(tabs);
    expect(content).toBeGreaterThan(actions);
    expect(html).toContain('href="/tenant/lease-1?tab=payments"');
    expect(html).toContain('aria-current="page"');
  });
});
