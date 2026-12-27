import "server-only";

import { cookies } from "next/headers";

import { z } from "zod";

import { getServerEnv } from "@/server/config/env";

import { relayUploadUrl } from "../lib/repair-media";

const ID = z.guid();
/** A chunk the browser sends; the client cuts 2 MB, the core takes at most 16 MB. */
const MAX_CHUNK = 8 * 1024 * 1024;
const BFF_RELAY = "/actions/repair-media-uploads";
/** Photos and videos are added from the tenant's screens; the core checks the person is a party to the lease. */
const RESERVE = `${BFF_RELAY}?view=tenant`;
const TUS_HEADERS = ["tus-resumable", "upload-offset", "upload-length"] as const;
const PASSED = new Set([400, 401, 403, 404, 409, 413, 422, 429]);
const draftSchema = z.object({
  kind: z.enum(["PHOTO", "VIDEO"]),
  fileName: z.string().trim().min(1).max(255),
  contentType: z.enum(["image/jpeg", "image/png", "video/mp4", "video/quicktime"]),
  sizeBytes: z.number().int().min(1).max(100_000_000),
  unitId: ID.optional(),
  commonAreaId: ID.optional(),
});
const reservationSchema = z.object({ documentId: ID, uploadUrl: z.string(), expiresAt: z.string() });

async function bffHeaders(extra: Record<string, string>): Promise<Record<string, string>> {
  const store = await cookies();
  const headers: Record<string, string> = { ...extra, cookie: store.toString() };
  const xsrf = store.get("XSRF-TOKEN")?.value;
  if (xsrf) headers["x-xsrf-token"] = xsrf;
  return headers;
}

function failure(status: number, body?: string): Response {
  const passed = PASSED.has(status);
  return new Response(passed && body ? body : null, {
    status: passed ? status : 502,
    headers: { "cache-control": "no-store", ...(passed && body ? { "content-type": "application/problem+json" } : {}) },
  });
}

/** Reserves a resumable upload of a repair photo or video (FR-MNT-01 AC-5); the answer points at this app's relay. */
export async function reserveRepairMedia(request: Request, fetcher: typeof fetch = fetch): Promise<Response> {
  const baseUrl = getServerEnv().bffBaseUrl;
  const draft = draftSchema.safeParse(await request.json().catch(() => null));
  if (!baseUrl) return failure(404);
  if (!draft.success) return failure(400);
  const upstream = await fetcher(new URL(RESERVE, baseUrl), {
    method: "POST",
    headers: await bffHeaders({ accept: "application/json", "content-type": "application/json" }),
    body: JSON.stringify(draft.data),
    cache: "no-store",
  });
  if (!upstream.ok) return failure(upstream.status, await upstream.text());
  const reservation = reservationSchema.safeParse(await upstream.json().catch(() => null));
  const uploadUrl = reservation.success ? relayUploadUrl(reservation.data.uploadUrl) : null;
  if (!reservation.success || !uploadUrl) return failure(502);
  return Response.json({ ...reservation.data, uploadUrl }, { status: 201, headers: { "cache-control": "no-store" } });
}

function target(organizationId: string, uploadId: string, baseUrl: string): URL | null {
  if (!ID.safeParse(organizationId).success || !ID.safeParse(uploadId).success) return null;
  return new URL(`${BFF_RELAY}/${organizationId}/${uploadId}`, baseUrl);
}

function tusAnswer(upstream: Response, body: BodyInit | null): Response {
  const headers = new Headers({ "cache-control": "no-store" });
  for (const name of TUS_HEADERS) {
    const value = upstream.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  if (body) headers.set("content-type", upstream.headers.get("content-type") ?? "application/problem+json");
  return new Response(body, { status: upstream.status, headers });
}

/** tus HEAD: how many bytes the core holds, so an interrupted upload resumes there. */
export async function repairMediaOffset(
  organizationId: string,
  uploadId: string,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const baseUrl = getServerEnv().bffBaseUrl;
  const url = baseUrl ? target(organizationId, uploadId, baseUrl) : null;
  if (!url) return failure(404);
  const upstream = await fetcher(url, {
    method: "HEAD",
    headers: await bffHeaders({ "tus-resumable": "1.0.0" }),
    cache: "no-store",
  });
  if (upstream.status >= 500) return failure(upstream.status);
  return tusAnswer(upstream, null);
}

/** tus PATCH: appends one chunk at the offset the browser gives; the core refuses any other offset with 409. */
export async function appendRepairMedia(
  organizationId: string,
  uploadId: string,
  request: Request,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const baseUrl = getServerEnv().bffBaseUrl;
  const url = baseUrl ? target(organizationId, uploadId, baseUrl) : null;
  if (!url) return failure(404);
  const offset = request.headers.get("upload-offset") ?? "";
  if (!/^\d{1,12}$/.test(offset) || request.headers.get("content-type") !== "application/offset+octet-stream") {
    return failure(400);
  }
  const chunk = await request.arrayBuffer();
  if (chunk.byteLength === 0 || chunk.byteLength > MAX_CHUNK) return failure(413);
  const upstream = await fetcher(url, {
    method: "PATCH",
    headers: await bffHeaders({
      "tus-resumable": "1.0.0",
      "upload-offset": offset,
      "content-type": "application/offset+octet-stream",
    }),
    body: chunk,
    cache: "no-store",
  });
  if (upstream.status >= 500) return failure(upstream.status);
  const text = upstream.status === 204 ? "" : await upstream.text();
  return tusAnswer(upstream, text || null);
}
