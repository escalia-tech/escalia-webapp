import { type AnchorHTMLAttributes, Children, createElement, isValidElement, type ReactNode } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { TenantHome } from "@/features/leases/components/tenant-home";
import { TenantLeaseRoute, TenantLeasesRoute } from "@/features/leases/components/tenant-route";
import { fetchTenantAnnexes, fetchTenantDocuments } from "@/features/leases/server/bylaws.service";
import { fetchTenantHome, fetchTenantLeases } from "@/features/leases/server/leases.service";
import { fetchTenantSchedule } from "@/features/leases/server/schedule.service";
import { fetchTenantMoveOut } from "@/features/move-out/server/move-out.service";
import { fetchTenantNotices } from "@/features/notices/server/notices.service";
import { fetchTenantRent } from "@/features/rent-payments/server/rent-payments.service";
import { fetchEntryNotices } from "@/features/showings/server/showings.service";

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
  getTranslations: async (namespace: string) => (key: string) =>
    namespace === "notices" || namespace === "showings.tenant" ? `${namespace}.${key}` : key,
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
  fetchTenantHome: vi.fn(async () => ({ unitLabel: "2", street: "10 Main", city: "Montréal" })),
  fetchTenantLanguage: async () => null,
  fetchTenantLeases: vi.fn(async () => []),
  fetchTenantSigning: async () => null,
}));
vi.mock("@/features/leases/server/bylaws.service", () => ({
  fetchTenantAnnexes: vi.fn(async () => null),
  fetchTenantDocuments: vi.fn(async () => null),
}));
vi.mock("@/features/leases/server/ledger.service", () => ({ fetchTenantLedger: async () => null }));
vi.mock("@/features/leases/server/messages.service", () => ({ fetchMessageThread: async () => undefined }));
vi.mock("@/features/leases/server/receipts.service", () => ({
  fetchTenantReceipts: async () => null,
  fetchTenantStatements: async () => null,
}));
vi.mock("@/features/leases/server/rent-split.service", () => ({ fetchRentSplit: async () => null }));
vi.mock("@/features/leases/server/schedule.service", () => ({ fetchTenantSchedule: vi.fn(async () => null) }));
vi.mock("@/features/leases/server/signing.service", () => ({ fetchTenantSigning: async () => null }));
vi.mock("@/features/move-out/server/move-out.service", () => ({ fetchTenantMoveOut: vi.fn(async () => undefined) }));
vi.mock("@/features/notices/server/notices.service", () => ({ fetchTenantNotices: vi.fn(async () => []) }));
vi.mock("@/features/payment-methods/server/payment-methods.service", () => ({
  fetchTenantPaymentMethod: async () => null,
}));
vi.mock("@/features/rent-payments/server/rent-payments.service", () => ({
  fetchTenantRent: vi.fn(async () => null),
  fetchTenantPaymentPlanProgress: async () => null,
}));
vi.mock("@/features/showings/server/showings.service", () => ({ fetchEntryNotices: vi.fn(async () => []) }));
vi.mock("@/features/leases/components/tenant-home", () => ({
  TenantHome: () => createElement("p", {}, "tenant-home-content"),
}));
vi.mock("@/features/notices/components/tenant-notices", () => ({
  TenantNotices: () => createElement("p", {}, "tenant-building-notices"),
}));
vi.mock("@/features/showings/components/tenant-entry-notices", () => ({
  TenantEntryNotices: () => createElement("p", {}, "tenant-entry-notices"),
}));

function containsElementType(node: ReactNode, target: unknown): boolean {
  return Children.toArray(node).some((child) => {
    if (!isValidElement<{ children?: ReactNode }>(child)) return false;
    return child.type === target || containsElementType(child.props.children, target);
  });
}

describe("tenant lease view navigation", () => {
  it("renders the tenant home without loading other tabs or repeating payment content", async () => {
    const html = renderToStaticMarkup(await TenantLeaseRoute({ id: lease.leaseId }));
    const tabs = html.indexOf('aria-label="tenant.views"');
    const content = html.indexOf("tenant-home-content");

    expect(tabs).toBeGreaterThan(-1);
    expect(content).toBeGreaterThan(tabs);
    expect(html).toContain('href="/tenant/lease-1?tab=payments"');
    expect(html).toContain('aria-current="page"');
    expect(fetchTenantDocuments).not.toHaveBeenCalled();
    expect(fetchTenantAnnexes).not.toHaveBeenCalled();
    expect(fetchTenantSchedule).not.toHaveBeenCalled();
    expect(fetchTenantRent).not.toHaveBeenCalled();
    expect(html).not.toContain("moveOut.sectionTitle");
  });

  it("shows a retry section when an opened move-out checklist cannot be loaded", async () => {
    vi.mocked(fetchTenantMoveOut).mockRejectedValueOnce(new Error("BFF unavailable"));

    const html = renderToStaticMarkup(await TenantLeaseRoute({ id: lease.leaseId }));

    expect(html).toContain("moveOut.sectionTitle");
  });

  it("surfaces failed building and entry notice reads on the tenant home", async () => {
    vi.mocked(fetchTenantNotices).mockRejectedValueOnce(new Error("BFF unavailable"));
    vi.mocked(fetchEntryNotices).mockRejectedValueOnce(new Error("BFF unavailable"));

    const html = renderToStaticMarkup(await TenantLeaseRoute({ id: lease.leaseId }));

    expect(html).toContain("notices.title");
    expect(html).toContain("showings.tenant.title");
  });

  it("identifies a lease with an unavailable address and offers recovery in the lease chooser", async () => {
    vi.mocked(fetchTenantLeases).mockResolvedValueOnce([lease]);
    vi.mocked(fetchTenantHome).mockRejectedValueOnce(new Error("BFF unavailable"));

    const html = renderToStaticMarkup(await TenantLeasesRoute({ all: true }));

    expect(html).toContain("tenant.homeAddress");
    expect(html).toContain("tenant.homeAddressUnavailable");
    expect(html).toContain('href="/tenant/lease-1"');
  });

  it("loads payment data only on the payments tab and leaves home content there", async () => {
    const page = await TenantLeaseRoute({ id: lease.leaseId, tab: "payments" });

    expect(containsElementType(page, TenantHome)).toBe(false);
    expect(fetchTenantHome).toHaveBeenCalledOnce();
    expect(fetchTenantRent).toHaveBeenCalledOnce();
    expect(fetchTenantSchedule).toHaveBeenCalledOnce();
    expect(fetchTenantDocuments).not.toHaveBeenCalled();
    expect(fetchTenantAnnexes).not.toHaveBeenCalled();
  });
});
