import { type ComponentProps, createElement } from "react";

import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import BuildingDetailLoading from "@/app/[locale]/(app)/buildings/[id]/loading";
import BuildingsLoading from "@/app/[locale]/(app)/buildings/loading";

describe("building loading states", () => {
  it("matches the buildings list and keeps its loading state announced", () => {
    const props = {
      locale: "en-CA",
      messages: { common: { a11y: { loading: "Loading" } } },
    } as ComponentProps<typeof NextIntlClientProvider>;
    const html = renderToStaticMarkup(createElement(NextIntlClientProvider, props, createElement(BuildingsLoading)));

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Loading");
    expect(html.match(/data-slot="skeleton"/g)).toHaveLength(13);
  });

  it("reserves space for all seven building sections", () => {
    const props = {
      locale: "en-CA",
      messages: { common: { a11y: { loading: "Loading" } } },
    } as ComponentProps<typeof NextIntlClientProvider>;
    const html = renderToStaticMarkup(
      createElement(NextIntlClientProvider, props, createElement(BuildingDetailLoading)),
    );

    expect(html.match(/h-9 w-28/g)).toHaveLength(7);
  });
});
