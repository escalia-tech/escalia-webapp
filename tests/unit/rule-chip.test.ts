import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { RuleChip } from "@/components/legal/rule-chip";

vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children: React.ReactNode }) =>
    createElement("a", { href, ...props }, children),
}));
vi.mock("@/components/ui/popover", () => ({
  Popover: ({ children }: { children: React.ReactNode }) => createElement("div", null, children),
  PopoverTrigger: ({ children, ...props }: { children: React.ReactNode }) =>
    createElement("button", { type: "button", ...props }, children),
  PopoverContent: ({ children, onOpenAutoFocus, ...props }: { children: React.ReactNode; onOpenAutoFocus?: unknown }) =>
    createElement("div", props, children),
}));

describe("legal guidance chips for maintenance dialogs", () => {
  it("uses the urgent-entry rule and opens the landlord access article", () => {
    const html = renderToStaticMarkup(createElement(RuleChip, { rule: "urgentEntry" }));

    expect(html).toContain("C.c.Q., art. 1931, 1934");
    expect(html).toContain("rules.known.urgentEntry.title");
    expect(html).toContain('href="/droits/landlord-access"');
  });

  it("uses the major-work notice rule and opens the tenant access article", () => {
    const html = renderToStaticMarkup(createElement(RuleChip, { rule: "majorWork", audience: "TENANT" }));

    expect(html).toContain("C.c.Q., art. 1922");
    expect(html).toContain("rules.known.majorWork.title");
    expect(html).toContain('href="/droits/tenant-access"');
  });
});
