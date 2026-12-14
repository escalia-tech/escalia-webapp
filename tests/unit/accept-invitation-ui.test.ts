import { type AnchorHTMLAttributes, createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { AcceptInvitationForm } from "@/features/leases/components/accept-invitation-form";

vi.mock("next-intl", () => ({
  useLocale: () => "en-CA",
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) => createElement("a", { href, ...props }),
}));
vi.mock("@/features/leases/server/leases.actions", () => ({
  acceptInvitationAction: vi.fn(),
  requestNewInvitationAction: vi.fn(),
}));

describe("invitation acceptance form", () => {
  it("associates the language label with its control and keeps legal documents reachable", () => {
    const html = renderToStaticMarkup(createElement(AcceptInvitationForm, { token: "invite-token" }));
    const language = html.match(/<label[^>]*for="([^"]+)"[^>]*>leases\.accept\.language<\/label>/);
    expect(language).not.toBeNull();
    expect(html).toMatch(new RegExp(`<select[^>]*id="${language?.[1]}"`));
    expect(html).toContain('name="language"');
    expect(html).toContain('href="/terms"');
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain("leases.accept.terms");
    expect(html).toContain("leases.accept.privacy");
  });
});
