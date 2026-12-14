import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const actionState = vi.hoisted(() => ({
  value: undefined as { status: "invalid"; reason: "title" | "date" | "interval" } | undefined,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useActionState: () => [actionState.value, vi.fn(), false],
  };
});
vi.mock("next-intl", () => ({ useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}` }));
vi.mock("@/i18n/navigation", () => ({ Link: "a" }));
vi.mock("@/features/preventive/server/preventive.actions", () => ({
  addCustomTaskAction: vi.fn(),
  addRecommendedAction: vi.fn(),
  addEquipmentAction: vi.fn(),
  completeOccurrenceAction: vi.fn(),
  scheduleOccurrenceAction: vi.fn(),
  skipOccurrenceAction: vi.fn(),
}));

import { CustomTaskForm } from "@/features/preventive/components/preventive-forms";

describe("custom preventive task form errors", () => {
  it.each([
    { reason: "title", label: "title" },
    { reason: "date", label: "firstDue" },
    { reason: "interval", label: "interval" },
  ] as const)("connects a $reason error to its field", ({ reason, label }) => {
    actionState.value = { status: "invalid", reason };
    const html = renderToStaticMarkup(createElement(CustomTaskForm, { buildingId: "building-1", today: "2026-12-14" }));
    const labelId = html.match(
      new RegExp(`<label[^>]*for="([^"]+)"[^>]*>repairs\\.preventive\\.custom\\.${label}<\\/label>`),
    )?.[1];

    expect(labelId).toBeTruthy();
    expect(html).toContain(`aria-invalid="true"`);
    expect(html).toContain(`aria-describedby="${labelId}-error"`);
    expect(html).toContain(`<p id="${labelId}-error"`);
    expect(html).toContain(`repairs.preventive.invalid.${reason}`);
    expect(html).not.toContain('role="alert"');
  });
});
