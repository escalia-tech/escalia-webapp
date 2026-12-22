import "server-only";

import { cookies } from "next/headers";

import { getServerEnv } from "@/server/config/env";

const BFF_STREAM = "/pages/events";

/**
 * FR-COM-01 BR-12: relays the signed-in person's live-update stream from the BFF to the browser as it comes. A lost
 * session passes on as 401 so the page falls back to polling; any other failure is a 502.
 */
export async function relayLiveEvents(request: Request, fetcher: typeof fetch = fetch): Promise<Response> {
  const store = await cookies();
  let upstream: Response;
  try {
    upstream = await fetcher(new URL(BFF_STREAM, getServerEnv().bffBaseUrl), {
      headers: { accept: "text/event-stream", cookie: store.toString() },
      signal: request.signal,
      cache: "no-store",
    });
  } catch {
    return new Response(null, { status: 502, headers: { "cache-control": "no-store" } });
  }
  if (!upstream.ok || !upstream.body) {
    return new Response(null, {
      status: upstream.status === 401 ? 401 : 502,
      headers: { "cache-control": "no-store" },
    });
  }
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}
