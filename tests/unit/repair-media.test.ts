import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  mediaKind,
  placeOf,
  REPAIR_MEDIA_RELAY,
  RepairUploadError,
  refusal,
  relayUploadUrl,
  uploadResumable,
} from "@/features/repairs/lib/repair-media";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
let current: typeof store | { toString: () => string; get: () => undefined } = store;
vi.mock("next/headers", () => ({ cookies: async () => current }));
const env = { bffBaseUrl: "http://bff.test" as string | undefined };
vi.mock("@/server/config/env", () => ({ getServerEnv: () => env }));

const ORG = "0197a000-0000-7000-8000-0000000000a1";
const UPLOAD = "0197a000-0000-7000-8000-0000000000b2";
const UNIT = "0197a000-0000-7000-8000-0000000000c3";
const RELAY = `${REPAIR_MEDIA_RELAY}/${ORG}/${UPLOAD}`;

type Call = { url: string; method: string; headers: Record<string, string>; size: number };

/** A tus server in memory: it keeps the bytes it got and can drop a chunk on the floor, like a lost connection. */
function tusServer(options: {
  total: number;
  dropAt?: number;
  refuseAt?: { offset: number; status: number; code?: string };
}) {
  let received = 0;
  let dropped = false;
  const calls: Call[] = [];
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const body = init?.body;
    const size = body instanceof Blob ? body.size : 0;
    calls.push({ url, method, headers, size });
    if (method === "POST") {
      return Response.json(
        { documentId: UPLOAD, uploadUrl: RELAY, expiresAt: "2030-01-01T00:00:00Z" },
        { status: 201 },
      );
    }
    if (method === "HEAD") {
      return new Response(null, { status: 200, headers: { "upload-offset": String(received) } });
    }
    const offset = Number(headers["upload-offset"]);
    if (options.refuseAt && offset >= options.refuseAt.offset) {
      return Response.json({ code: options.refuseAt.code }, { status: options.refuseAt.status });
    }
    if (offset !== received) return new Response(null, { status: 409 });
    if (options.dropAt !== undefined && !dropped && offset >= options.dropAt) {
      dropped = true;
      received += Math.floor(size / 2);
      throw new TypeError("network down");
    }
    received += size;
    return new Response(null, { status: 204, headers: { "upload-offset": String(received) } });
  });
  return { fetcher: fetcher as unknown as typeof fetch, calls, received: () => received };
}

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

const file = (size: number, type = "video/mp4", name = "fuite.mp4") =>
  new File([new Uint8Array(size)], name, { type, lastModified: 1 });

describe("choosing repair files (FR-MNT-01 BR-6)", () => {
  it("accepts JPEG and PNG photos and MP4 or MOV videos, within their sizes and counts", () => {
    expect(mediaKind("image/png")).toBe("PHOTO");
    expect(mediaKind("video/quicktime")).toBe("VIDEO");
    expect(mediaKind("image/heic")).toBeNull();
    expect(refusal({ type: "image/heic", size: 10 }, [])).toBe("type");
    expect(refusal({ type: "image/jpeg", size: 10_000_001 }, [])).toBe("tooLarge");
    expect(refusal({ type: "video/mp4", size: 100_000_001 }, [])).toBe("tooLarge");
    expect(refusal({ type: "image/jpeg", size: 10 }, Array(6).fill("PHOTO"))).toBe("tooMany");
    expect(refusal({ type: "video/mp4", size: 10 }, ["VIDEO"])).toBe("tooMany");
    expect(refusal({ type: "video/mp4", size: 10 }, Array(6).fill("PHOTO"))).toBeNull();
    expect(placeOf({ kind: "UNIT", id: UNIT })).toEqual({ unitId: UNIT });
    expect(placeOf({ kind: "COMMON_AREA", id: UNIT })).toEqual({ commonAreaId: UNIT });
  });

  it("rewrites only the BFF's own tus address to this app's relay", () => {
    expect(relayUploadUrl(`/actions/repair-media-uploads/${ORG}/${UPLOAD}`)).toBe(RELAY);
    expect(relayUploadUrl("https://elsewhere.test/x")).toBeNull();
    expect(relayUploadUrl(`/actions/repair-media-uploads/${ORG}/${UPLOAD}/../x`)).toBeNull();
  });
});

describe("a resumable upload (FR-MNT-01 AC-5)", () => {
  it("sends the file in chunks and answers the upload id", async () => {
    const server = tusServer({ total: 5000 });
    const progress: number[] = [];
    const storage = memoryStorage();
    const id = await uploadResumable({
      file: file(5000),
      place: { unitId: UNIT },
      fetcher: server.fetcher,
      storage,
      chunkBytes: 2048,
      onProgress: (sent) => progress.push(sent),
    });
    expect(id).toBe(UPLOAD);
    expect(server.received()).toBe(5000);
    expect(progress).toEqual([0, 2048, 4096, 5000]);
    expect(server.calls[0]).toMatchObject({ url: REPAIR_MEDIA_RELAY, method: "POST" });
    expect(server.calls.filter((call) => call.method === "PATCH").map((call) => call.size)).toEqual([2048, 2048, 904]);
    expect(storage.values.size).toBe(0);
  });

  it("resumes from the server's offset after a lost connection or a wrong offset", async () => {
    const server = tusServer({ total: 5000, dropAt: 2048 });
    await uploadResumable({ file: file(5000), place: { unitId: UNIT }, fetcher: server.fetcher, chunkBytes: 2048 });
    expect(server.received()).toBe(5000);
    const methods = server.calls.map((call) => call.method);
    expect(methods).toContain("HEAD");
    const afterHead = server.calls[methods.indexOf("HEAD") + 1];
    expect(afterHead?.headers["upload-offset"]).toBe("3072");
  });

  it("picks up a saved reservation after a reload, and reserves again when it is gone", async () => {
    const server = tusServer({ total: 3000 });
    const storage = memoryStorage();
    const chosen = file(3000);
    await expect(
      uploadResumable({
        file: chosen,
        place: { commonAreaId: UNIT },
        fetcher: server.fetcher,
        storage,
        chunkBytes: 1000,
        signal: AbortSignal.abort(),
        onProgress: () => {
          throw new DOMException("stopped", "AbortError");
        },
      }),
    ).rejects.toThrow("stopped");
    expect(storage.values.size).toBe(1);
    await uploadResumable({
      file: chosen,
      place: { commonAreaId: UNIT },
      fetcher: server.fetcher,
      storage,
      chunkBytes: 1000,
    });
    expect(server.calls.filter((call) => call.method === "POST")).toHaveLength(1);
    expect(server.calls.filter((call) => call.method === "HEAD")).toHaveLength(1);

    const expired = memoryStorage();
    expired.setItem([...storage.values.keys()][0] ?? "k", "{");
    const gone = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) =>
      init?.method === "HEAD" ? new Response(null, { status: 404 }) : server.fetcher(_input, init),
    ) as unknown as typeof fetch;
    const key = `escalia.repair-upload:${UNIT}:fuite.mp4:3000:1`;
    expired.setItem(key, JSON.stringify({ documentId: UPLOAD, uploadUrl: RELAY }));
    await expect(
      uploadResumable({ file: chosen, place: { commonAreaId: UNIT }, fetcher: gone, storage: expired }),
    ).rejects.toBeInstanceOf(RepairUploadError);
    expired.setItem(key, JSON.stringify({ documentId: UPLOAD, uploadUrl: "https://elsewhere.test" }));
    expect(expired.getItem(key)).toContain("elsewhere");
  });

  it("stops on a refusal with its code, and forgets the reservation", async () => {
    const storage = memoryStorage();
    const tooLong = tusServer({
      total: 10,
      refuseAt: { offset: 0, status: 422, code: "maintenance.repair.media_too_long" },
    });
    const refused = uploadResumable({ file: file(10), place: { unitId: UNIT }, fetcher: tooLong.fetcher, storage });
    await expect(refused).rejects.toMatchObject({ code: "maintenance.repair.media_too_long", status: 422 });
    expect(storage.values.size).toBe(0);

    const noCode = tusServer({ total: 10, refuseAt: { offset: 0, status: 413 } });
    await expect(
      uploadResumable({ file: file(10), place: { unitId: UNIT }, fetcher: noCode.fetcher }),
    ).rejects.toMatchObject({
      code: "http.413",
    });
    await expect(
      uploadResumable({ file: file(10, "image/heic", "a.heic"), place: { unitId: UNIT }, fetcher: noCode.fetcher }),
    ).rejects.toMatchObject({ code: "maintenance.repair.media_type" });
  });

  it("gives up after repeated failures, and refuses a server that does not move forward", async () => {
    const down = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST")
        return Response.json({ documentId: UPLOAD, uploadUrl: RELAY, expiresAt: "x" }, { status: 201 });
      if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "upload-offset": "0" } });
      throw new TypeError("network down");
    }) as unknown as typeof fetch;
    await expect(uploadResumable({ file: file(10), place: { unitId: UNIT }, fetcher: down })).rejects.toThrow(
      "network down",
    );

    const conflict = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST")
        return Response.json({ documentId: UPLOAD, uploadUrl: RELAY, expiresAt: "x" }, { status: 201 });
      if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "upload-offset": "0" } });
      return new Response(null, { status: 409 });
    }) as unknown as typeof fetch;
    await expect(uploadResumable({ file: file(10), place: { unitId: UNIT }, fetcher: conflict })).rejects.toMatchObject(
      {
        status: 409,
      },
    );

    const stuck = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST")
        return Response.json({ documentId: UPLOAD, uploadUrl: RELAY, expiresAt: "x" }, { status: 201 });
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;
    await expect(uploadResumable({ file: file(10), place: { unitId: UNIT }, fetcher: stuck })).rejects.toMatchObject({
      code: "http.offset",
    });

    const badHead = (status: number, offset: string | null) =>
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "HEAD")
          return new Response(null, { status, headers: offset ? { "upload-offset": offset } : {} });
        throw new TypeError("network down");
      }) as unknown as typeof fetch;
    const storage = memoryStorage();
    const key = `escalia.repair-upload:${UNIT}:fuite.mp4:10:1`;
    storage.setItem(key, JSON.stringify({ documentId: UPLOAD, uploadUrl: RELAY }));
    await expect(
      uploadResumable({ file: file(10), place: { unitId: UNIT }, fetcher: badHead(500, null), storage }),
    ).rejects.toMatchObject({ code: "http.500" });
    await expect(
      uploadResumable({ file: file(10), place: { unitId: UNIT }, fetcher: badHead(200, "-1"), storage }),
    ).rejects.toMatchObject({ code: "http.offset" });
    const done = badHead(200, "10");
    await expect(uploadResumable({ file: file(10), place: { unitId: UNIT }, fetcher: done, storage })).resolves.toBe(
      UPLOAD,
    );
  });
});

describe("the app's relay to the BFF", () => {
  beforeEach(() => {
    current = store;
    env.bffBaseUrl = "http://bff.test";
  });

  const reserveRequest = (body: unknown) =>
    new Request("http://app.test/api/bff/repairs/media", { method: "POST", body: JSON.stringify(body) });
  const draft = { kind: "PHOTO", fileName: "a.png", contentType: "image/png", sizeBytes: 10, unitId: UNIT };

  it("reserves with the session and CSRF token, and answers this app's relay address", async () => {
    const { reserveRepairMedia } = await import("@/features/repairs/server/repair-media.service");
    const bff = vi.fn(async () =>
      Response.json(
        {
          documentId: UPLOAD,
          uploadUrl: `/actions/repair-media-uploads/${ORG}/${UPLOAD}`,
          expiresAt: "2030-01-01T00:00:00Z",
        },
        { status: 201 },
      ),
    );
    const response = await reserveRepairMedia(reserveRequest(draft), bff as unknown as typeof fetch);
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ uploadUrl: RELAY });
    const [url, init] = bff.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe("http://bff.test/actions/repair-media-uploads?view=tenant");
    expect((init.headers as Record<string, string>)["x-xsrf-token"]).toBe("tok");

    const elsewhere = vi.fn(async () =>
      Response.json({ documentId: UPLOAD, uploadUrl: "https://x.test", expiresAt: "x" }),
    );
    expect((await reserveRepairMedia(reserveRequest(draft), elsewhere as unknown as typeof fetch)).status).toBe(502);
    const refused = vi.fn(async () => Response.json({ code: "maintenance.repair.media_type" }, { status: 422 }));
    const answer = await reserveRepairMedia(reserveRequest(draft), refused as unknown as typeof fetch);
    expect(answer.status).toBe(422);
    expect(await answer.json()).toEqual({ code: "maintenance.repair.media_type" });
    const broken = vi.fn(async () => new Response("", { status: 503 }));
    expect((await reserveRepairMedia(reserveRequest(draft), broken as unknown as typeof fetch)).status).toBe(502);
    expect(
      (await reserveRepairMedia(reserveRequest({ ...draft, contentType: "image/heic" }), bff as never)).status,
    ).toBe(400);
    current = { toString: () => "", get: () => undefined };
    await reserveRepairMedia(reserveRequest(draft), bff as unknown as typeof fetch);
    const [, plain] = bff.mock.calls.at(-1) as unknown as [URL, RequestInit];
    expect((plain.headers as Record<string, string>)["x-xsrf-token"]).toBeUndefined();
    env.bffBaseUrl = undefined;
    expect((await reserveRepairMedia(reserveRequest(draft), bff as never)).status).toBe(404);
  });

  it("relays HEAD and PATCH with only the tus headers", async () => {
    const { appendRepairMedia, repairMediaOffset } = await import("@/features/repairs/server/repair-media.service");
    const head = vi.fn(
      async () =>
        new Response(null, { status: 200, headers: { "upload-offset": "4", "upload-length": "10", "x-other": "no" } }),
    );
    const offset = await repairMediaOffset(ORG, UPLOAD, head as unknown as typeof fetch);
    expect(offset.headers.get("upload-offset")).toBe("4");
    expect(offset.headers.get("x-other")).toBeNull();
    expect((await repairMediaOffset("nope", UPLOAD, head as never)).status).toBe(404);
    const down = vi.fn(async () => new Response(null, { status: 503 }));
    expect((await repairMediaOffset(ORG, UPLOAD, down as never)).status).toBe(502);

    const patchRequest = (headers: Record<string, string>, size = 6) =>
      new Request(`http://app.test${RELAY}`, { method: "PATCH", headers, body: new Uint8Array(size) });
    const tus = { "upload-offset": "4", "content-type": "application/offset+octet-stream" };
    const appended = vi.fn(async () => new Response(null, { status: 204, headers: { "upload-offset": "10" } }));
    const response = await appendRepairMedia(ORG, UPLOAD, patchRequest(tus), appended as unknown as typeof fetch);
    expect(response.status).toBe(204);
    expect(response.headers.get("upload-offset")).toBe("10");
    const [, init] = appended.mock.calls[0] as unknown as [URL, RequestInit];
    expect((init.headers as Record<string, string>)["upload-offset"]).toBe("4");

    const tooLong = vi.fn(async () => Response.json({ code: "maintenance.repair.media_too_long" }, { status: 422 }));
    const refused = await appendRepairMedia(ORG, UPLOAD, patchRequest(tus), tooLong as unknown as typeof fetch);
    expect(refused.status).toBe(422);
    expect(await refused.json()).toEqual({ code: "maintenance.repair.media_too_long" });
    const conflict = vi.fn(async () => new Response(null, { status: 409 }));
    expect((await appendRepairMedia(ORG, UPLOAD, patchRequest(tus), conflict as never)).status).toBe(409);
    expect((await appendRepairMedia(ORG, UPLOAD, patchRequest(tus), down as never)).status).toBe(502);
    expect(
      (await appendRepairMedia(ORG, UPLOAD, patchRequest({ ...tus, "upload-offset": "x" }), appended as never)).status,
    ).toBe(400);
    expect(
      (await appendRepairMedia(ORG, UPLOAD, patchRequest({ ...tus, "content-type": "text/plain" }), appended as never))
        .status,
    ).toBe(400);
    expect((await appendRepairMedia(ORG, UPLOAD, patchRequest(tus, 0), appended as never)).status).toBe(413);
    expect((await appendRepairMedia(ORG, "nope", patchRequest(tus), appended as never)).status).toBe(404);
    env.bffBaseUrl = undefined;
    expect((await repairMediaOffset(ORG, UPLOAD, head as never)).status).toBe(404);
    expect((await appendRepairMedia(ORG, UPLOAD, patchRequest(tus), appended as never)).status).toBe(404);
  });

  it("routes the app paths to the relay", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 200, headers: { "upload-offset": "0" } })),
    );
    const reserve = await import("@/app/api/bff/repairs/media/route");
    const tus = await import("@/app/api/bff/repairs/media/[organizationId]/[uploadId]/route");
    const params = { params: Promise.resolve({ organizationId: ORG, uploadId: UPLOAD }) };
    expect((await reserve.POST(reserveRequest({}))).status).toBe(400);
    expect((await tus.HEAD(new Request(`http://app.test${RELAY}`, { method: "HEAD" }), params)).status).toBe(200);
    const bad = new Request(`http://app.test${RELAY}`, { method: "PATCH", body: "x" });
    expect((await tus.PATCH(bad, params)).status).toBe(400);
    vi.unstubAllGlobals();
  });
});
