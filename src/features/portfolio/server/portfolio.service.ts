import "server-only";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { fetchBffPage } from "@/server/bff-pages/client";

import {
  type BuildingPage,
  type BuildingRow,
  type BuildingsPage,
  type BuildingsQuery,
  buildingPageSchema,
  buildingsPageSchema,
  PAGE_SIZE,
} from "../schemas/portfolio.schema";
import { unitFinancesSchema } from "../schemas/unit-finances";

const BUILDING_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The buildings of the signed-in organization (FR-PORT-01). The BFF and the core own every rule. */
export function fetchBuildings(query: BuildingsQuery, language: string): Promise<BuildingsPage> {
  return fetchBffPage("buildings.list", "/pages/buildings", buildingsPageSchema, {
    language,
    query: {
      q: query.q,
      page: String(query.page),
      pageSize: String(PAGE_SIZE),
      includeArchived: query.includeArchived ? "true" : undefined,
    },
  });
}

/** Loads every active building for workflows where omitting a later page could change an entity relationship. */
export async function fetchAllBuildings(language: string): Promise<BuildingRow[]> {
  const first = await fetchBuildings({ q: undefined, page: 1, includeArchived: false }, language);
  if (first.pageSize < 1) throw new ApplicationError("upstream.unavailable", "Building list has an invalid page size");

  const pageCount = Math.ceil(first.total / first.pageSize);
  const pages = [first];
  for (let start = 2; start <= pageCount; start += 5) {
    const batch = Array.from({ length: Math.min(5, pageCount - start + 1) }, (_, index) => start + index);
    pages.push(
      ...(await Promise.all(
        batch.map((page) => fetchBuildings({ q: undefined, page, includeArchived: false }, language)),
      )),
    );
  }
  return pages.flatMap((page) => page.items);
}

export function fetchBuilding(id: string, language: string): Promise<BuildingPage> {
  if (!BUILDING_ID.test(id)) {
    throw new ApplicationError("resource.not_found", "Building not found");
  }
  return fetchBffPage("buildings.get", `/pages/buildings/${id}`, buildingPageSchema, { language });
}

export function fetchUnitFinances(buildingId: string, language: string) {
  return fetchBffPage(
    "buildings.unitFinances",
    `/pages/buildings/${encodeURIComponent(buildingId)}/unit-finances`,
    unitFinancesSchema,
    { language },
  );
}
