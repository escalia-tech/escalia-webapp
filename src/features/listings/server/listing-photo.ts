import "server-only";

import { getServerEnv } from "@/server/config/env";

const SLUG = /^[a-z0-9]{10}$/;
const POSITION = /^(?:[1-9]|1\d|20)$/;
const IMAGE = /^image\/(?:png|jpeg)$/;

/** One photo of a published listing, read for anyone with the link; only an image is ever passed on (BR-3, BR-8). */
export async function fetchListingPhoto(params: URLSearchParams, fetcher: typeof fetch = fetch): Promise<Response> {
  const slug = params.get("slug");
  const position = params.get("position");
  const baseUrl = getServerEnv().bffBaseUrl;
  if (slug === null || !SLUG.test(slug) || position === null || !POSITION.test(position) || !baseUrl) {
    return new Response(null, { status: 404 });
  }
  const upstream = await fetcher(new URL(`/pages/public/listings/${slug}/photos/${position}`, baseUrl), {
    headers: { accept: "image/*" },
    cache: "no-store",
  });
  const type = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok) return new Response(null, { status: upstream.status === 404 ? 404 : 502 });
  if (!IMAGE.test(type)) return new Response(null, { status: 502 });
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "content-type": type,
      "cache-control": "public, max-age=3600",
      "x-content-type-options": "nosniff",
    },
  });
}
