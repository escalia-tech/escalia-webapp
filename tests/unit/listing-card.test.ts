import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ListingCard } from "@/features/listings/components/listing-card";
import type { Listing } from "@/features/listings/schemas/listings.schema";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useFormatter: () => ({ number: () => "CAD 1,500", dateTime: () => "Jul 1, 2027" }),
}));
vi.mock("@/components/legal/rule-chip", () => ({ RuleChip: () => null }));
vi.mock("@/features/listings/server/listings.actions", () => ({
  addPhotoAction: vi.fn(),
  closeListingAction: vi.fn(),
  createListingAction: vi.fn(),
  pauseListingAction: vi.fn(),
  publishListingAction: vi.fn(),
  removePhotoAction: vi.fn(),
  updateListingAction: vi.fn(),
}));

const listing: Listing = {
  id: "listing-1",
  unitId: "unit-1",
  unitLabel: "201",
  buildingId: "building-1",
  slug: "abcdefghij",
  state: "PUBLISHED",
  titleFr: "Appartement lumineux",
  titleEn: null,
  descriptionFr: "Près du métro",
  descriptionEn: null,
  rentCents: 150_000,
  availableOn: "2027-07-01",
  showExactAddress: false,
  criteria: [],
  facts: {
    type: "FOUR_AND_HALF",
    rooms: 4.5,
    included: [],
    parking: "NONE",
    storage: "NONE",
    accessibility: [],
    street: "rue Saint-Denis",
    city: "Montréal",
  },
  photos: [],
  warnings: [],
  closeReason: null,
  views: 8,
};

describe("listing card", () => {
  it("shows listing status, a public link and actions without opening the editor by default", () => {
    const html = renderToStaticMarkup(createElement(ListingCard, { unitId: listing.unitId, listing }));

    expect(html).toContain("statusDetails.PUBLISHED.title");
    expect(html).toContain("/l/abcdefghij");
    expect(html).toContain("copyLink");
    expect(html).toContain("summary.rent");
    expect(html).toContain("summary.availableOn");
    expect(html).toContain("edit");
    expect(html).not.toContain('name="titleFr"');
    expect(html).not.toContain("confirm.rented.title");
  });
});
