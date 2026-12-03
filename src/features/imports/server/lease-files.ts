import "server-only";

import { cookies } from "next/headers";

import { getServerEnv } from "@/server/config/env";

import { ID } from "../schemas/imports.schema";

const MAX_PAGE = 999;

/**
 * The kept PDF of one file of a lease batch, or one of its pages as a PNG, as the BFF serves it to the landlord who owns
 * it (FR-PORT-03 section 7: the document beside the review). Read for this request only, never cached.
 */
export async function fetchImportFileContent(
  params: URLSearchParams,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const fileId = params.get("fileId");
  const rawPage = params.get("page");
  const page = rawPage === null ? undefined : Number(rawPage);
  const baseUrl = getServerEnv().bffBaseUrl;
  const pageOk = page === undefined || (Number.isInteger(page) && page >= 1 && page <= MAX_PAGE);
  if (fileId === null || !ID.test(fileId) || !pageOk || !baseUrl) return new Response(null, { status: 404 });
  const type = page === undefined ? "application/pdf" : "image/png";
  const path =
    page === undefined ? `/pages/imports/files/${fileId}/document` : `/pages/imports/files/${fileId}/pages/${page}`;
  const upstream = await fetcher(new URL(path, baseUrl), {
    headers: { accept: type, cookie: (await cookies()).toString() },
    cache: "no-store",
  });
  if (upstream.status === 403 || upstream.status === 404) return new Response(null, { status: upstream.status });
  if (!upstream.ok) return new Response(null, { status: 502 });
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "content-type": type,
      "cache-control": "no-store",
      "content-disposition": page === undefined ? 'inline; filename="bail.pdf"' : "inline",
      "x-content-type-options": "nosniff",
    },
  });
}
