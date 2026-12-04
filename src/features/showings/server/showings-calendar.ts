import "server-only";

import { getServerEnv } from "@/server/config/env";

import { isId, isToken } from "../schemas/showings.schema";

/** The calendar file of a booking, fetched with the token of the email; no session is involved. */
export async function fetchCalendar(params: URLSearchParams): Promise<Response> {
  const booking = params.get("booking") ?? "";
  const token = params.get("token") ?? "";
  const baseUrl = getServerEnv().bffBaseUrl;
  if (!baseUrl || !isId(booking) || !isToken(token)) return new Response(null, { status: 404 });
  const url = new URL(`/pages/public/showing-bookings/${booking}/calendar`, baseUrl);
  url.searchParams.set("token", token);
  const upstream = await fetch(url, { headers: { accept: "text/calendar" }, cache: "no-store" });
  if (!upstream.ok) return new Response(null, { status: upstream.status === 404 ? 404 : 502 });
  return new Response(await upstream.text(), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'attachment; filename="visite.ics"',
      "cache-control": "no-store",
    },
  });
}
