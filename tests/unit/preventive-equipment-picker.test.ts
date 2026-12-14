import { jsx } from "react/jsx-runtime";

import { IntlProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { EquipmentForm } from "@/features/preventive/components/preventive-forms";

import repairs from "../../messages/en-CA/repairs.json";

vi.mock("@/features/preventive/server/preventive.actions", () => ({
  addCustomTaskAction: vi.fn(),
  addEquipmentAction: vi.fn(),
  addRecommendedAction: vi.fn(),
  completeOccurrenceAction: vi.fn(),
  scheduleOccurrenceAction: vi.fn(),
  skipOccurrenceAction: vi.fn(),
}));
vi.mock("@/i18n/navigation", () => ({ Link: "a" }));

describe("preventive equipment unit selector", () => {
  it("uses a searchable control while keeping the optional unitId form value", () => {
    const html = renderToStaticMarkup(
      jsx(IntlProvider, {
        locale: "en-CA",
        timeZone: "UTC",
        messages: { repairs },
        children: jsx(EquipmentForm, {
          buildingId: "building-1",
          today: "2026-12-14",
          units: [
            { id: "unit-1", label: "4B" },
            { id: "unit-2", label: "5A" },
          ],
        }),
      }),
    );

    expect(html).toContain('name="unitId" value=""');
    expect(html).toContain('aria-label="Unit"');
    expect(html).toContain('role="combobox"');
    expect(html).not.toContain('<select name="unitId"');
  });
});
