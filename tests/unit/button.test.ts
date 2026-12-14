import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Button, buttonVariants } from "@/components/ui/button";
import { toggleVariants } from "@/components/ui/toggle";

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

  it("keeps compact button variants large enough for coarse-pointer controls", () => {
    for (const size of ["xs", "sm", "lg", "icon-xs", "icon-sm", "icon-lg"] as const) {
      const classes = buttonVariants({ size });
      expect(classes, size).toContain("pointer-coarse:min-h-11");
      expect(classes, size).toContain("pointer-coarse:min-w-11");
    }
  });

  it("keeps compact toggle variants large enough for coarse-pointer controls", () => {
    for (const size of ["default", "sm", "lg"] as const) {
      const classes = toggleVariants({ size });
      expect(classes, size).toContain("pointer-coarse:min-h-11");
      expect(classes, size).toContain("pointer-coarse:min-w-11");
    }
  });
});
