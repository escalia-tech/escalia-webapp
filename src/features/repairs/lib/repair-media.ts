/**
 * Resumable upload of a repair photo or video (FR-MNT-01 AC-4, AC-5), over the tus 1.0.0 core protocol: reserve, then
 * PATCH chunks at the offset the server holds. A lost connection is resumed from the server's offset (HEAD), and the
 * reservation is kept in local storage so choosing the same file again after a reload picks up where it stopped.
 */

export const REPAIR_MEDIA_RELAY = "/api/bff/repairs/media";
export const REPAIR_PHOTO_MAX_BYTES = 10_000_000;
export const REPAIR_VIDEO_MAX_BYTES = 100_000_000;
export const REPAIR_PHOTO_COUNT = 6;
export const REPAIR_VIDEO_COUNT = 1;
export const REPAIR_CHUNK_BYTES = 2 * 1024 * 1024;
const PHOTO_TYPES = new Set(["image/jpeg", "image/png"]);
const VIDEO_TYPES = new Set(["video/mp4", "video/quicktime"]);
const RETRIES = 4;
const STORE_PREFIX = "escalia.repair-upload:";
const BFF_PREFIX = "/actions/repair-media-uploads/";
const ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const RELAYED = new RegExp(`^${BFF_PREFIX}(${ID})/(${ID})$`, "i");

export type RepairMediaKind = "PHOTO" | "VIDEO";
export type RepairPlace = { unitId: string } | { commonAreaId: string };
export type MediaRefusal = "type" | "tooLarge" | "tooMany";

/** Where a repair's files are reserved: its unit or its common area. */
export function placeOf(location: { kind: "UNIT" | "COMMON_AREA"; id: string }): RepairPlace {
  return location.kind === "UNIT" ? { unitId: location.id } : { commonAreaId: location.id };
}

/** The BFF's tus address of an upload, as this app's own relay route; null for anything else. */
export function relayUploadUrl(uploadUrl: string): string | null {
  const match = RELAYED.exec(uploadUrl);
  return match ? `${REPAIR_MEDIA_RELAY}/${match[1]}/${match[2]}` : null;
}

export function mediaKind(contentType: string): RepairMediaKind | null {
  if (PHOTO_TYPES.has(contentType)) return "PHOTO";
  if (VIDEO_TYPES.has(contentType)) return "VIDEO";
  return null;
}

/** Why a chosen file cannot be added, before anything is sent; null when it can. */
export function refusal(file: { type: string; size: number }, chosen: readonly RepairMediaKind[]): MediaRefusal | null {
  const kind = mediaKind(file.type);
  if (!kind) return "type";
  if (file.size > (kind === "PHOTO" ? REPAIR_PHOTO_MAX_BYTES : REPAIR_VIDEO_MAX_BYTES)) return "tooLarge";
  const count = chosen.filter((other) => other === kind).length;
  return count >= (kind === "PHOTO" ? REPAIR_PHOTO_COUNT : REPAIR_VIDEO_COUNT) ? "tooMany" : null;
}

/** A refusal from the server, by its problem code (for example `maintenance.repair.media_too_long`). */
export class RepairUploadError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
    this.name = "RepairUploadError";
  }
}

type Saved = { documentId: string; uploadUrl: string };
type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;
export type UploadOptions = {
  file: File;
  place: RepairPlace;
  fetcher?: typeof fetch;
  storage?: Storage | null;
  chunkBytes?: number;
  onProgress?: (sent: number, total: number) => void;
  signal?: AbortSignal;
};

function storeKey(file: File, place: RepairPlace): string {
  const where = "unitId" in place ? place.unitId : place.commonAreaId;
  return `${STORE_PREFIX}${where}:${file.name}:${file.size}:${file.lastModified}`;
}

function saved(storage: Storage | null, key: string): Saved | null {
  try {
    const value: unknown = JSON.parse(storage?.getItem(key) ?? "null");
    if (value && typeof value === "object" && "documentId" in value && "uploadUrl" in value) {
      const { documentId, uploadUrl } = value as Record<string, unknown>;
      if (typeof documentId === "string" && typeof uploadUrl === "string" && uploadUrl.startsWith(REPAIR_MEDIA_RELAY)) {
        return { documentId, uploadUrl };
      }
    }
  } catch {
    // A damaged entry is ignored: the file is reserved again.
  }
  return null;
}

async function problemCode(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  const code = body && typeof body === "object" && "code" in body ? (body as { code: unknown }).code : null;
  return typeof code === "string" ? code : `http.${response.status}`;
}

async function serverOffset(fetcher: typeof fetch, url: string, signal?: AbortSignal): Promise<number | null> {
  const response = await fetcher(url, { method: "HEAD", headers: { "tus-resumable": "1.0.0" }, signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new RepairUploadError(`http.${response.status}`, response.status);
  const offset = Number(response.headers.get("upload-offset"));
  if (!Number.isSafeInteger(offset) || offset < 0) throw new RepairUploadError("http.offset", response.status);
  return offset;
}

async function reserve(fetcher: typeof fetch, file: File, place: RepairPlace, signal?: AbortSignal): Promise<Saved> {
  const kind = mediaKind(file.type);
  if (!kind) throw new RepairUploadError("maintenance.repair.media_type", 422);
  const response = await fetcher(REPAIR_MEDIA_RELAY, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind, fileName: file.name, contentType: file.type, sizeBytes: file.size, ...place }),
    signal,
  });
  if (!response.ok) throw new RepairUploadError(await problemCode(response), response.status);
  const { documentId, uploadUrl } = (await response.json()) as Saved;
  return { documentId, uploadUrl };
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/** Sends the file and answers the upload id to attach to the request; resumes after a lost connection. */
export async function uploadResumable({
  file,
  place,
  fetcher = fetch,
  storage = null,
  chunkBytes = REPAIR_CHUNK_BYTES,
  onProgress,
  signal,
}: UploadOptions): Promise<string> {
  const key = storeKey(file, place);
  let upload = saved(storage, key);
  let offset = upload ? await serverOffset(fetcher, upload.uploadUrl, signal) : null;
  if (!upload || offset === null) {
    upload = await reserve(fetcher, file, place, signal);
    offset = 0;
    storage?.setItem(key, JSON.stringify(upload));
  }
  let failures = 0;
  onProgress?.(offset, file.size);
  while (offset < file.size) {
    let response: Response;
    try {
      response = await fetcher(upload.uploadUrl, {
        method: "PATCH",
        headers: {
          "tus-resumable": "1.0.0",
          "upload-offset": String(offset),
          "content-type": "application/offset+octet-stream",
        },
        body: file.slice(offset, Math.min(offset + chunkBytes, file.size)),
        signal,
      });
    } catch (error) {
      if (isAbort(error) || ++failures > RETRIES) throw error;
      offset = (await serverOffset(fetcher, upload.uploadUrl, signal)) ?? 0;
      continue;
    }
    if (response.status === 409 && ++failures <= RETRIES) {
      offset = (await serverOffset(fetcher, upload.uploadUrl, signal)) ?? 0;
      continue;
    }
    if (!response.ok) {
      if (response.status !== 409) storage?.removeItem(key);
      throw new RepairUploadError(await problemCode(response), response.status);
    }
    const next = Number(response.headers.get("upload-offset"));
    if (!Number.isSafeInteger(next) || next <= offset) throw new RepairUploadError("http.offset", response.status);
    offset = next;
    failures = 0;
    onProgress?.(offset, file.size);
  }
  storage?.removeItem(key);
  return upload.documentId;
}
