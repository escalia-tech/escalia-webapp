import { createElement } from "react";

import { frCA } from "date-fns/locale";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Calendar } from "@/components/ui/calendar";

describe("shadcn calendar primitive", () => {
  it("renders a localized single-date grid with the selected value", () => {
    const selected = new Date(2026, 11, 14, 12);
    const html = renderToStaticMarkup(
      createElement(Calendar, {
        mode: "single",
        selected,
        defaultMonth: selected,
        locale: frCA,
      }),
    );

    expect(html).toContain('data-slot="calendar"');
    expect(html).toContain('role="grid"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain("pointer-coarse:[--cell-size:--spacing(11)]");
    expect(html).toContain("décembre");
  });
});
