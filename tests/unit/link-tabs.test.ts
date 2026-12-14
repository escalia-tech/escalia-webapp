import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { type LinkTab, LinkTabs, tabOverflowEdges, tabScrollTarget } from "@/components/ui/link-tabs";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => createElement("a", { href, ...props }),
}));

const tabs: LinkTab[] = [
  { key: "overview", href: "/buildings/one", label: "Overview" },
  { key: "units", href: "/buildings/one?tab=units", label: "Units" },
  { key: "leases", href: "/buildings/one?tab=leases", label: "Leases" },
  { key: "documents", href: "/buildings/one?tab=documents", label: "Documents" },
];

describe("horizontal link tabs", () => {
  it("marks the current tab and preserves a touch-sized link target", () => {
    const html = renderToStaticMarkup(createElement(LinkTabs, { label: "Maple House", tabs, current: "leases" }));

    expect(html).toContain('aria-label="Maple House"');
    expect(html).toContain('href="/buildings/one?tab=leases" aria-current="page"');
    expect(html).toContain("pointer-coarse:h-11");
  });

  it("shows an edge cue only where more tabs are available", () => {
    expect(tabOverflowEdges(0, 320, 680)).toEqual({ left: false, right: true });
    expect(tabOverflowEdges(180, 320, 680)).toEqual({ left: true, right: true });
    expect(tabOverflowEdges(360, 320, 680)).toEqual({ left: true, right: false });
    expect(tabOverflowEdges(0, 320, 320)).toEqual({ left: false, right: false });
  });

  it("moves only enough to bring the active tab into view", () => {
    expect(tabScrollTarget({ left: 0, width: 320, scrollLeft: 0 }, { left: 350, width: 80 })).toBe(110);
    expect(tabScrollTarget({ left: 0, width: 320, scrollLeft: 200 }, { left: -100, width: 60 })).toBe(100);
    expect(tabScrollTarget({ left: 0, width: 320, scrollLeft: 0 }, { left: 120, width: 80 })).toBeUndefined();
  });
});
