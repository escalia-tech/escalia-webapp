import { getLocale } from "next-intl/server";
import { z } from "zod";

import { toBuildingSearchResults } from "@/features/portfolio/lib/building-search";
import { fetchBuildings } from "@/features/portfolio/server/portfolio.service";
import { bffHandler, parseSearchParams } from "@/server/bff/with-bff";

/**
 * Command-palette building search, backed by the organization's portfolio page contract.
 * Keep this local endpoint because the client command palette uses TanStack Query.
 */
const searchQuerySchema = z.object({ q: z.string().trim().min(2).max(80) });

export const GET = bffHandler(
  { route: "/api/bff/buildings", operation: "portfolio.buildings.search" },
  async ({ request }) => {
    const { q } = parseSearchParams(searchQuerySchema, request.url);
    return {
      data: toBuildingSearchResults(await fetchBuildings({ q, page: 1, includeArchived: false }, await getLocale())),
    };
  },
);
