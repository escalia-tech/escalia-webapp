import { type ComponentProps, createElement } from "react";

import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ContractorCombobox, selectedContractorLabel } from "@/features/contracts/components/contractor-combobox";
import type { Contractor } from "@/features/contracts/schemas/contracts.schema";

const contractors = [{ id: "active-1", name: "North Star Plumbing" }] as Contractor[];

describe("contractor selection", () => {
  it("uses searchable active contractor options and preserves archived names", () => {
    expect(selectedContractorLabel(contractors, "active-1", null, "No contractor")).toBe("North Star Plumbing");
    expect(selectedContractorLabel(contractors, "archived-1", "Old Plumbing Co.", "No contractor")).toBe(
      "Old Plumbing Co.",
    );
    expect(selectedContractorLabel(contractors, "", null, "No contractor")).toBe("No contractor");
  });

  it("submits the selection and exposes a labelled, keyboard-operable combobox", () => {
    const providerProps = {
      locale: "en-CA",
      messages: {
        contracts: { fields: { noContractor: "No contractor", searchContractors: "Search contractors" } },
      },
    } as ComponentProps<typeof NextIntlClientProvider>;
    const html = renderToStaticMarkup(
      createElement(
        NextIntlClientProvider,
        providerProps,
        createElement(ContractorCombobox, {
          id: "contractor-field",
          name: "contractorId",
          contractors,
          initialValue: "active-1",
          savedName: null,
        }),
      ),
    );

    expect(html).toContain('type="hidden" name="contractorId" value="active-1"');
    expect(html).toContain('id="contractor-field"');
    expect(html).toContain('role="combobox"');
    expect(html).toContain("North Star Plumbing");
  });
});
