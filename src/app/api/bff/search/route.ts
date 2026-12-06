import { getLocale } from "next-intl/server";
import { z } from "zod";

import { bffHandler, parseSearchParams } from "@/server/bff/with-bff";
import { fetchBffPage } from "@/server/bff-pages/client";

const querySchema = z.object({ q: z.string().trim().min(1).max(100) });
const resultsSchema = z.object({
  partial: z.boolean(),
  items: z.array(
    z.object({
      kind: z.enum(["LEASE", "UNIT", "TENANT"]),
      id: z.uuid(),
      label: z.string(),
      context: z.string(),
    }),
  ),
});

type SearchResults = z.infer<typeof resultsSchema>;

export const GET = bffHandler({ route: "/api/bff/search", operation: "portfolio.search" }, async ({ request }) => {
  const query = parseSearchParams(querySchema, request.url);
  const data: SearchResults = await fetchBffPage("portfolio.search", "/pages/search", resultsSchema, {
    language: await getLocale(),
    query,
  });
  return { data };
});
