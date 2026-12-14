import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PreventiveSection } from "@/features/preventive/components/preventive-section";
import type { BuildingMaintenance } from "@/features/preventive/schemas/preventive.schema";
import { fetchBuildingMaintenance } from "@/features/preventive/server/preventive.service";

vi.mock("next-intl/server", () => ({
  getLocale: async () => "en-CA",
  getTranslations: async () => (key: string, values?: { count?: number }) => {
    if (key === "equipment.count") return `${values?.count} item`;
    if (key === "history.count") return `${values?.count} completed task`;
    if (key === "dueCount") return `${values?.count} tasks due now`;
    return key;
  },
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => createElement("a", { href, ...props }),
  redirect: vi.fn(),
}));

vi.mock("@/features/preventive/server/preventive.service", () => ({ fetchBuildingMaintenance: vi.fn() }));

vi.mock("@/features/preventive/components/preventive-forms", () => ({
  CompleteForm: () => createElement("form", { "data-testid": "complete-form" }),
  CustomTaskForm: () => createElement("form", { "data-testid": "custom-task-form" }),
  EquipmentForm: () => createElement("form", { "data-testid": "equipment-form" }),
  RecommendedForm: () => createElement("form", { "data-testid": "recommended-form" }),
  ScheduleForm: () => createElement("form", { "data-testid": "schedule-form" }),
  SkipForm: () => createElement("button", { type: "button" }, "skip"),
}));

const page: BuildingMaintenance = {
  buildingId: "building-1",
  today: "2026-12-13",
  equipment: [
    {
      id: "equipment-1",
      buildingId: "building-1",
      type: "WATER_HEATER",
      installedOn: "2020-01-01",
      documentIds: [],
      endOfLifeYear: null,
      endOfLifeSoon: false,
    },
  ],
  tasks: [
    {
      id: "task-1",
      buildingId: "building-1",
      templateCode: "SMOKE_ALARM_TEST",
      recurrence: { kind: "EVERY_MONTHS", intervalMonths: 12 },
      requiresUnitEntry: false,
      affectsServices: false,
      scope: "BUILDING",
      unitIds: [],
      nextDueOn: "2026-12-12",
      fromDoneDate: false,
      active: true,
    },
  ],
  open: [
    {
      id: "occurrence-1",
      taskId: "task-1",
      dueOn: "2026-12-12",
      state: "PLANNED",
      overdue: true,
      documentIds: [],
      noticeIds: [],
    },
  ],
  history: [
    {
      id: "history-1",
      taskId: "task-1",
      dueOn: "2026-11-12",
      state: "DONE",
      overdue: false,
      doneOn: "2026-11-12",
      doneBy: "Landlord",
      note: null,
      documentIds: [],
      noticeIds: [],
    },
  ],
  templates: [],
};

describe("the building overview's preventive maintenance hierarchy", () => {
  beforeEach(() => vi.mocked(fetchBuildingMaintenance).mockResolvedValue(page));

  it("keeps due work visible and collapses equipment and history behind counted summaries", async () => {
    const html = renderToStaticMarkup(await PreventiveSection({ buildingId: "building-1", units: [] }));

    expect(html).toContain("1 tasks due now");
    expect(html).toContain("templates.SMOKE_ALARM_TEST");
    expect(html).toContain('data-testid="maintenance-equipment"');
    expect(html).toContain('aria-label="1 item"');
    expect(html).toContain('data-testid="maintenance-history"');
    expect(html).toContain('aria-label="1 completed task"');
    expect(html).not.toMatch(/<details[^>]*data-testid="maintenance-equipment"[^>]*\bopen(?:=|\s|>)/);
    expect(html).not.toMatch(/<details[^>]*data-testid="maintenance-history"[^>]*\bopen(?:=|\s|>)/);
    expect(html.indexOf("Smoke alarm test")).toBeLessThan(html.indexOf('data-testid="maintenance-equipment"'));
    expect(html.indexOf('data-testid="maintenance-equipment"')).toBeLessThan(
      html.indexOf('data-testid="maintenance-history"'),
    );
  });
});
