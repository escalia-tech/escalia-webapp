import "server-only";

import { cookies } from "next/headers";

import { getServerEnv } from "@/server/config/env";

import { isId } from "../schemas/applications.schema";

/**
 * A proof of an application, stamped "Usage limité à la candidature" (FR-APP-02 section 11), read for this request only
 * and never cached. Without the applicant's consent the core answers 403 (FR-APP-03 AC-2).
 */
export async function fetchApplicationDocument(
  params: URLSearchParams,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const applicationId = params.get("application");
  const documentId = params.get("document");
  const baseUrl = getServerEnv().bffBaseUrl;
  if (applicationId === null || !isId(applicationId) || documentId === null || !isId(documentId) || !baseUrl) {
    return new Response(null, { status: 404 });
  }
  const upstream = await fetcher(new URL(`/pages/applications/${applicationId}/documents/${documentId}`, baseUrl), {
    headers: { accept: "application/pdf", cookie: (await cookies()).toString() },
    cache: "no-store",
  });
  if (!upstream.ok) {
    return new Response(null, { status: upstream.status === 404 || upstream.status === 403 ? upstream.status : 502 });
  }
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "cache-control": "no-store",
      "content-disposition": `inline; filename="preuve-${documentId.slice(0, 8)}.pdf"`,
      "x-content-type-options": "nosniff",
    },
  });
}
