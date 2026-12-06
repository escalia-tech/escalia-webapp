import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Button } from "@/components/ui/button";

describe("Button", () => {
  it("renders an asChild link as a single slotted element", () => {
    const html = renderToStaticMarkup(
      createElement(
        Button,
        { asChild: true, variant: "outline" },
        createElement("a", { href: "/buildings" }, "Buildings"),
      ),
    );
    expect(html).toContain('<a href="/buildings"');
    expect(html).toContain('data-variant="outline"');
    expect(html).not.toContain("<button");
  });

  it("disables a pending native button and keeps its label", () => {
    const html = renderToStaticMarkup(createElement(Button, { pending: true }, "Save"));
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("disabled");
    expect(html).toContain("animate-spin");
    expect(html).toContain("Save</button>");
  });
});
