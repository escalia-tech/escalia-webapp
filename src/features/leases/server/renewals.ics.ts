import "server-only";

import { cookies } from "next/headers";

import { getServerEnv } from "@/server/config/env";

/** FR-REN-01 BR-7, AC-6: the renewal deadlines as an iCalendar file, read for this request only and never cached. */
export async function fetchRenewalsIcs(fetcher: typeof fetch = fetch): Promise<Response> {
  const baseUrl = getServerEnv().bffBaseUrl;
  if (!baseUrl) return new Response(null, { status: 404 });
  const upstream = await fetcher(new URL("/actions/renewals.ics", baseUrl), {
    headers: { accept: "text/calendar", cookie: (await cookies()).toString() },
    cache: "no-store",
  });
  if (upstream.status === 401 || upstream.status === 403) return new Response(null, { status: upstream.status });
  if (!upstream.ok) return new Response(null, { status: 502 });
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "cache-control": "no-store",
      "content-disposition": 'attachment; filename="renouvellements.ics"',
      "x-content-type-options": "nosniff",
    },
  });
}
