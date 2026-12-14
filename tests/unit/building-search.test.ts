import { describe, expect, it } from "vitest";

import { toBuildingSearchResults } from "@/features/portfolio/lib/building-search";
import { buildingsPageSchema } from "@/features/portfolio/schemas/portfolio.schema";

const building = (index: number, displayName = `Building ${index}`) => ({
  id: `building-${index}`,
  code: `CODE-${index}`,
  displayName,
  street: `${index} Main Street`,
  city: "Montréal",
  jurisdiction: "CA-QC/montreal",
  unitCount: 6,
  archived: false,
});

describe("portfolio building search results", () => {
  it("maps confirmed BFF building fields into navigable command-palette results", () => {
    const page = buildingsPageSchema.parse({
      items: [building(1, "Villeray Apartments")],
      page: 1,
      pageSize: 25,
      total: 1,
    });

    expect(toBuildingSearchResults(page)).toEqual({
      items: [
        {
          id: "building-1",
          label: "Villeray Apartments",
          city: "Montréal",
          searchText: "Villeray Apartments CODE-1 Montréal 1 Main Street",
        },
      ],
    });
  });

  it("falls back to the building code when no display name is set and caps the command palette at ten", () => {
    const page = buildingsPageSchema.parse({
      items: Array.from({ length: 12 }, (_, index) => building(index, index === 0 ? "" : `Building ${index}`)),
      page: 1,
      pageSize: 25,
      total: 12,
    });

    const hits = toBuildingSearchResults(page).items;
    expect(hits).toHaveLength(10);
    expect(hits[0]?.label).toBe("CODE-0");
  });
});
