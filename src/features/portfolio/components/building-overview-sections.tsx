import { Fragment, type ReactNode } from "react";

/** The overview leads with due work, then notices, finance summaries, and infrequent payment settings. */
export const BUILDING_OVERVIEW_ORDER = ["maintenance", "notices", "finances", "paymentSettings"] as const;
export type BuildingOverviewSection = (typeof BUILDING_OVERVIEW_ORDER)[number];

export function BuildingOverviewSections({ sections }: { sections: Record<BuildingOverviewSection, ReactNode> }) {
  return (
    <div className="grid gap-6">
      {BUILDING_OVERVIEW_ORDER.map((key) => (
        <Fragment key={key}>{sections[key]}</Fragment>
      ))}
    </div>
  );
}
