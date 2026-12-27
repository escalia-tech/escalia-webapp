import { describe, expect, it, vi } from "vitest";

const redirect = vi.fn((_args: unknown) => {
  throw new Error("navigation redirect");
});

vi.mock("next-intl", () => ({ hasLocale: (locales: string[], locale: string) => locales.includes(locale) }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "fr-CA",
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/server/auth/shell", () => ({ fetchShellRoles: async () => ["TENANT"] }));
vi.mock("@/i18n/navigation", () => ({
  Link: () => null,
  redirect: (args: unknown) => redirect(args),
}));

describe("payments route access", () => {
  it("FR-LEDG-06 AC-7: redirects a tenant from /payments to the tenant portal", async () => {
    const { PaymentsRoute } = await import("@/features/payments/components/payments-route");

    await expect(PaymentsRoute({ rawQuery: {} })).rejects.toThrow("navigation redirect");
    expect(redirect).toHaveBeenCalledWith({ href: "/tenant", locale: "fr-CA" });
    // The first import of the payments page is slow while the full suite runs with coverage.
  }, 20_000);
});
