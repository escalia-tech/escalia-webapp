import type { BuildingsPage } from "../schemas/portfolio.schema";

export interface BuildingSearchHit {
  id: string;
  label: string;
  city: string;
  searchText: string;
}

export interface BuildingSearchResults {
  items: BuildingSearchHit[];
}

/** Shape the confirmed portfolio page contract for the command palette. Archived buildings never enter this query. */
export function toBuildingSearchResults(page: BuildingsPage, limit = 10): BuildingSearchResults {
  return {
    items: page.items.slice(0, limit).map((building) => ({
      id: building.id,
      label: building.displayName || building.code,
      city: building.city,
      searchText: `${building.displayName} ${building.code} ${building.city} ${building.street}`,
    })),
  };
}
