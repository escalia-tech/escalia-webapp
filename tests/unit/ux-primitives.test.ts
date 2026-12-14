import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CurrencyInput } from "@/components/forms/currency-input";
import { SearchableFormSelect } from "@/components/ui/combobox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

describe("shadcn form patterns preserve native contracts", () => {
  it("submits a searchable selection under the existing FormData name and value", () => {
    const html = renderToStaticMarkup(
      createElement(SearchableFormSelect, {
        id: "payments-building",
        name: "building",
        defaultValue: "building-1",
        placeholder: "All buildings",
        searchLabel: "Search buildings",
        emptyLabel: "No matching building",
        ariaLabel: "Building",
        options: [
          { value: "", label: "All buildings" },
          { value: "building-1", label: "Villeray" },
        ],
      }),
    );

    expect(html).toContain('<input type="hidden" name="building" value="building-1"');
    expect(html).toContain('role="combobox"');
    expect(html).toContain("Villeray");
  });

  it("adds a currency affordance without changing the amount field name or value", () => {
    const html = renderToStaticMarkup(
      createElement(CurrencyInput, { name: "municipalTax.current", defaultValue: "1250,00" }),
    );

    expect(html).toContain("$");
    expect(html).toContain('name="municipalTax.current"');
    expect(html).toContain('inputMode="decimal"');
    expect(html).toContain("tabular-nums");
    expect(html).toContain('value="1250,00"');
  });

  it("keeps radio choices in the same named form field", () => {
    const html = renderToStaticMarkup(
      createElement(
        RadioGroup,
        { name: "unit.1.occupancy", defaultValue: "RENTED" },
        createElement(RadioGroupItem, { value: "RENTED" }),
        createElement(RadioGroupItem, { value: "VACANT" }),
      ),
    );

    expect(html).toContain('name="unit.1.occupancy"');
    expect(html).toContain('value="RENTED"');
    expect(html).toContain('value="VACANT"');
  });
});
