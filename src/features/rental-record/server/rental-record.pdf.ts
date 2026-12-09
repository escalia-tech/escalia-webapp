import "server-only";

import { cookies } from "next/headers";

import { getServerEnv } from "@/server/config/env";

import { parsePeriod } from "../schemas/rental-record.schema";

/**
 * FR-TEN-05 BR-5: "Historique de paiement du loyer", made now by the core for the signed-in person and sealed. Never
 * cached; the rent appears only when the tenant ticks it (AC-8).
 */
export async function fetchRentalRecordPdf(params: URLSearchParams, fetcher: typeof fetch = fetch): Promise<Response> {
  const baseUrl = getServerEnv().bffBaseUrl;
  if (!baseUrl) return new Response(null, { status: 404 });
  const url = new URL("/pages/my-rental-record/pdf", baseUrl);
  url.searchParams.set("period", parsePeriod(params.get("period") ?? undefined));
  url.searchParams.set("includeRent", params.get("includeRent") === "on" ? "true" : "false");
  const upstream = await fetcher(url, {
    headers: { accept: "application/pdf", cookie: (await cookies()).toString() },
    cache: "no-store",
  });
  if (!upstream.ok) return new Response(null, { status: upstream.status === 401 ? 401 : 502 });
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "cache-control": "no-store",
      "content-disposition": 'attachment; filename="historique-paiement-loyer.pdf"',
      "x-content-type-options": "nosniff",
    },
  });
}
