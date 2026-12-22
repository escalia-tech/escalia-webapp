export const BUILDING_TABS = ["overview", "units", "leases", "loyers", "contracts", "bylaws", "documents"] as const;
export type BuildingTab = (typeof BUILDING_TABS)[number];

/** The French route documented for the leases tab remains valid alongside its internal English key. */
export function buildingTab(value: string | undefined): BuildingTab {
  if (value === "baux") return "leases";
  return BUILDING_TABS.includes(value as BuildingTab) ? (value as BuildingTab) : "overview";
}
