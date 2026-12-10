import "server-only";

import { cookies } from "next/headers";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";
import { getServerEnv } from "@/server/config/env";

import { type DataExportOutcome, type DataExports, dataExportsSchema } from "../schemas/data-export.schema";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The signed-in person's own exports; the BFF and the core take no person, so they are never anyone else's. */
export function fetchDataExports(language: string): Promise<DataExports> {
  return fetchBffPage("me.data-exports", "/pages/me/data-exports", dataExportsSchema, { language });
}

/** AC-9: the core refuses a second request within 24 hours and says when the next one is possible. */
export async function requestDataExport(language: string): Promise<DataExportOutcome> {
  const result = await postBffAction("me.data-exports.request", "/actions/request-data-export", {}, language);
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}

/** The ZIP of one ready export, streamed for this request only and never cached. */
export async function fetchDataExportFile(params: URLSearchParams, fetcher: typeof fetch = fetch): Promise<Response> {
  const id = params.get("id");
  const baseUrl = getServerEnv().bffBaseUrl;
  if (id === null || !ID.test(id) || !baseUrl) return new Response(null, { status: 404 });
  const upstream = await fetcher(new URL(`/pages/me/data-exports/${id}/file`, baseUrl), {
    headers: { accept: "application/zip", cookie: (await cookies()).toString() },
    cache: "no-store",
  });
  if (upstream.status === 403 || upstream.status === 404) return new Response(null, { status: upstream.status });
  if (!upstream.ok) return new Response(null, { status: 502 });
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "content-type": "application/zip",
      "cache-control": "no-store",
      "content-disposition": 'attachment; filename="escalia-mes-donnees.zip"',
      "x-content-type-options": "nosniff",
    },
  });
}
