import { type ComponentProps, createElement } from "react";

import { type AbstractIntlMessages, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { checkKey } from "@/features/imports/schemas/lease-batches.schema";

import englishImports from "../../messages/en-CA/imports.json";
import frenchImports from "../../messages/fr-CA/imports.json";

vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("@/features/imports/server/lease-batches.actions", () => ({}));

async function dropZone(locale: "en-CA" | "fr-CA") {
  const { LeaseDropZone } = await import("@/features/imports/components/lease-batch-actions");
  const messages: AbstractIntlMessages = { imports: locale === "en-CA" ? englishImports : frenchImports };
  const providerProps = { locale, timeZone: "America/Toronto", messages } as ComponentProps<
    typeof NextIntlClientProvider
  >;
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      providerProps,
      createElement(LeaseDropZone, { batchId: "0197a000-0000-7000-8000-000000000001", room: 10 }),
    ),
  );
}

describe("the rescan tip (FR-OCR-01 BR-8b), informative only", () => {
  it("the upload area says a flat, sharp scan gives better and faster results, in English and French", async () => {
    expect(await dropZone("en-CA")).toContain(englishImports.leases.scanTip);
    expect(await dropZone("fr-CA")).toContain(frenchImports.leases.scanTip);
    expect(englishImports.leases.scanTip).toContain("better and faster results");
    expect(frenchImports.leases.scanTip).toContain("meilleurs et plus rapides");
  });

  it("the review shows the rescan check with its own message, never as a refusal", () => {
    expect(checkKey({ code: "rescan" })).toBe("checks.rescan");
    expect(englishImports.leases.checks.rescan).toContain(
      "A flat, straight scan or photo gives better and faster results",
    );
    expect(frenchImports.leases.checks.rescan).toContain("résultats meilleurs et plus rapides");
  });
});
