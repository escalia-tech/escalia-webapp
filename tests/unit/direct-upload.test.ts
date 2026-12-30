import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POLL_TIMES, sendDirect, sha256Hex } from "@/features/portfolio/components/direct-upload";
import { parseDirectUpload, parseDirectVersion } from "@/features/portfolio/schemas/documents.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));

const ID = "0197a000-0000-7000-8000-000000000001";
const UPLOAD = "0197a000-0000-7000-8000-0000000000e1";
// The SHA-256 of the three bytes 1, 2, 3.
const SHA = "039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81";
const DRAFT = {
  category: "BUILDING_RECORDS",
  fileName: "plan.pdf",
  contentType: "application/pdf",
  sizeBytes: 45,
  sha256: SHA,
};
const file = new File([new Uint8Array([1, 2, 3])], "plan.pdf", { type: "application/pdf" });
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe("M2: the draft the browser gives before it sends a file", () => {
  it("keeps what the core needs, trims the title, names a nameless file", () => {
    expect(parseDirectUpload({ ...DRAFT, title: "  Plan  " })).toEqual({ ...DRAFT, title: "Plan" });
    expect(parseDirectUpload({ ...DRAFT, title: "  ", fileName: "" })).toEqual({ ...DRAFT, fileName: "document" });
  });

  it("refuses an empty file, a type the vault does not take, a file too large, an unknown category", () => {
    expect(parseDirectUpload({ ...DRAFT, sizeBytes: 0 })).toBe("file");
    expect(parseDirectUpload({ ...DRAFT, sizeBytes: 1.5 })).toBe("file");
    expect(parseDirectUpload({ ...DRAFT, contentType: "text/plain" })).toBe("file");
    expect(parseDirectUpload({ ...DRAFT, sizeBytes: 26 * 1024 * 1024 })).toBe("tooLarge");
    expect(parseDirectUpload({ ...DRAFT, category: "NOPE" })).toBe("category");
    expect(parseDirectUpload({ ...DRAFT, sha256: "ABC" })).toBe("file");
  });
});

describe("M2: the draft of a new version", () => {
  const VERSION = { fileName: "plan.pdf", contentType: "application/pdf", sizeBytes: 45, sha256: SHA };

  it("keeps the file's facts only, and names a nameless file", () => {
    expect(parseDirectVersion(VERSION)).toEqual(VERSION);
    expect(parseDirectVersion({ ...VERSION, fileName: "" })).toEqual({ ...VERSION, fileName: "document" });
  });

  it("refuses what the upload form refuses", () => {
    expect(parseDirectVersion({ ...VERSION, sizeBytes: 0 })).toBe("file");
    expect(parseDirectVersion({ ...VERSION, contentType: "text/plain" })).toBe("file");
    expect(parseDirectVersion({ ...VERSION, sha256: "abc" })).toBe("file");
    expect(parseDirectVersion({ ...VERSION, sizeBytes: 26 * 1024 * 1024 })).toBe("tooLarge");
  });
});

describe("M2: the browser measures the file", () => {
  it("gives the file's SHA-256 in hex, and none where the page has no digest", async () => {
    expect(await sha256Hex(file)).toBe(SHA);
    vi.stubGlobal("crypto", {});
    try {
      expect(await sha256Hex(file)).toBeUndefined();
      expect(await sendDirect(file, { open: vi.fn() } as never)).toBe("fallback");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("M2: sending a file straight to Media", () => {
  const steps = () => ({
    open: vi.fn(async () => ({
      status: "opened" as const,
      uploadId: UPLOAD,
      url: "https://s3.test/put",
      headers: { a: "1" },
    })),
    confirm: vi.fn(async () => ({ status: "checking" as const })),
    state: vi.fn(async () => ({ status: "done" as const })),
    put: vi.fn(async () => new Response(null, { status: 200 })),
    wait: vi.fn(async () => undefined),
    checking: vi.fn(),
  });

  it("puts the file at Media's address with its headers, then follows Media's check until it is done", async () => {
    const given = steps();
    expect(await sendDirect(file, given)).toEqual({ status: "done" });
    expect(given.open).toHaveBeenCalledWith(SHA);
    expect(given.put).toHaveBeenCalledWith("https://s3.test/put", { method: "PUT", headers: { a: "1" }, body: file });
    expect(given.checking).toHaveBeenCalled();
    expect(given.state).toHaveBeenCalledTimes(1);
  });

  it("falls back to the usual form when the vault keeps its files itself, and passes Escalia's refusals on", async () => {
    const fallback = { ...steps(), open: vi.fn(async () => ({ status: "unavailable" as const })) };
    expect(await sendDirect(file, fallback)).toBe("fallback");
    const refused = {
      ...steps(),
      open: vi.fn(async () => ({ status: "invalid" as const, reason: "tooLarge" as const })),
    };
    expect(await sendDirect(file, refused)).toEqual({ status: "invalid", reason: "tooLarge" });
  });

  it("a failed or refused PUT is a refusal; a file still checked when the form stops waiting is late", async () => {
    expect(await sendDirect(file, { ...steps(), put: vi.fn(async () => new Response(null, { status: 403 })) })).toEqual(
      {
        status: "refused",
        message: undefined,
      },
    );
    expect(
      await sendDirect(file, { ...steps(), put: vi.fn(async () => Promise.reject(new Error("offline"))) }),
    ).toEqual({ status: "refused", message: undefined });
    const late = { ...steps(), state: vi.fn(async () => ({ status: "checking" as const })) };
    expect(await sendDirect(file, late)).toEqual({ status: "late" });
    expect(late.wait).toHaveBeenCalledTimes(POLL_TIMES);
    const refusedByMedia = { ...steps(), confirm: vi.fn(async () => ({ status: "refused" as const, message: "Non" })) };
    expect(await sendDirect(file, refusedByMedia)).toEqual({ status: "refused", message: "Non" });
  });
});

describe("M2: the server side of a direct upload", () => {
  beforeEach(() => {
    vi.resetModules();
    revalidatePath.mockReset();
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("opens the upload at the BFF with the subject and the checked draft", async () => {
    const fetcher = vi.fn(async () =>
      json(201, {
        uploadId: UPLOAD,
        uploadUrl: "https://s3.test/put",
        method: "PUT",
        requiredHeaders: { "Content-Type": "application/pdf" },
        expiresAt: "2026-12-27T20:00:00Z",
      }),
    );
    vi.stubGlobal("fetch", fetcher);
    const { openDirectUploadAction } = await import("@/features/portfolio/server/documents.actions");

    expect(await openDirectUploadAction("UNIT", ID, DRAFT)).toEqual({
      status: "opened",
      uploadId: UPLOAD,
      url: "https://s3.test/put",
      headers: { "Content-Type": "application/pdf" },
    });
    const [url, init] = fetcher.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.pathname).toBe("/actions/open-document-upload");
    expect(JSON.parse(String(init.body))).toEqual({ subjectType: "UNIT", subjectId: ID, ...DRAFT });
  });

  it("reads 'not offered here' as the usual form, and any other refusal or odd answer as a refusal", async () => {
    const { openDirectUpload } = await import("@/features/portfolio/server/documents.service");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(404, { code: "documents.direct_upload_unavailable" })),
    );
    expect(await openDirectUpload("UNIT", ID, DRAFT, "fr-CA")).toEqual({ status: "unavailable" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json(422, {
          code: "documents.quota_exceeded",
          detail: "Votre espace de stockage est plein. Retirez des documents ou écrivez-nous.",
        }),
      ),
    );
    expect((await openDirectUpload("UNIT", ID, DRAFT, "fr-CA")).status).toBe("refused");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(201, { uploadId: UPLOAD })),
    );
    expect(await openDirectUpload("UNIT", ID, DRAFT, "fr-CA")).toEqual({ status: "refused", message: undefined });
    expect(await openDirectUpload("UNIT", "nope", DRAFT, "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await openDirectUpload("UNIT", ID, { ...DRAFT, sizeBytes: 0 }, "fr-CA")).toEqual({
      status: "invalid",
      reason: "file",
    });
  });

  it("opens a new version at the BFF with the document and the file's facts only", async () => {
    const fetcher = vi.fn(async () =>
      json(201, {
        uploadId: UPLOAD,
        uploadUrl: "https://s3.test/put",
        method: "PUT",
        requiredHeaders: { "x-amz-checksum-sha256": "c2hh" },
        expiresAt: "2026-12-27T20:00:00Z",
      }),
    );
    vi.stubGlobal("fetch", fetcher);
    const { openDirectVersionAction } = await import("@/features/portfolio/server/documents.actions");
    const version = { fileName: "plan.pdf", contentType: "application/pdf", sizeBytes: 45, sha256: SHA };

    expect(await openDirectVersionAction(ID, version)).toEqual({
      status: "opened",
      uploadId: UPLOAD,
      url: "https://s3.test/put",
      headers: { "x-amz-checksum-sha256": "c2hh" },
    });
    const [url, init] = fetcher.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.pathname).toBe(`/actions/open-document-version-upload/${ID}`);
    expect(JSON.parse(String(init.body))).toEqual(version);
  });

  it("a new version: 'not offered here' is the usual form; a pending one, a bad id or file is refused", async () => {
    const { openDirectVersionUpload } = await import("@/features/portfolio/server/documents.service");
    const version = { fileName: "plan.pdf", contentType: "application/pdf", sizeBytes: 45, sha256: SHA };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(404, { code: "documents.direct_upload_unavailable" })),
    );
    expect(await openDirectVersionUpload(ID, version, "fr-CA")).toEqual({ status: "unavailable" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json(409, {
          code: "documents.version_upload_pending",
          detail: "Une nouvelle version de ce document est en cours de vérification. Réessayez dans un instant.",
        }),
      ),
    );
    expect(await openDirectVersionUpload(ID, version, "fr-CA")).toEqual({
      status: "refused",
      message: "Une nouvelle version de ce document est en cours de vérification. Réessayez dans un instant.",
    });
    expect(await openDirectVersionUpload("nope", version, "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await openDirectVersionUpload(ID, { ...version, sizeBytes: 0 }, "fr-CA")).toEqual({
      status: "invalid",
      reason: "file",
    });
  });

  it("confirms and follows the upload; the panel is refreshed once the document exists", async () => {
    const actions = await import("@/features/portfolio/server/documents.actions");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(200, { uploadId: UPLOAD, state: "CHECKING" })),
    );
    expect(await actions.confirmDirectUploadAction(UPLOAD)).toEqual({ status: "checking" });
    expect(revalidatePath).not.toHaveBeenCalled();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(200, { uploadId: UPLOAD, state: "OPEN" })),
    );
    expect(await actions.directUploadStateAction(UPLOAD)).toEqual({ status: "checking" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(200, { uploadId: UPLOAD, state: "AVAILABLE", documentId: ID })),
    );
    expect(await actions.directUploadStateAction(UPLOAD)).toEqual({ status: "done" });
    expect(revalidatePath).toHaveBeenCalled();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(200, { uploadId: UPLOAD, state: "REFUSED" })),
    );
    expect(await actions.directUploadStateAction(UPLOAD)).toEqual({ status: "refused", message: undefined });
  });

  it("a confirmation refused or answered oddly, or an id that is not one, is a refusal", async () => {
    const service = await import("@/features/portfolio/server/documents.service");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json(403, {
          code: "documents.organization_closed",
          detail:
            "Cette organisation est fermée : ses fichiers ne peuvent plus être déposés ni ouverts. Ses dossiers sont conservés.",
        }),
      ),
    );
    expect((await service.confirmDirectUpload(UPLOAD, "fr-CA")).status).toBe("refused");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(200, { state: "CHECKING" })),
    );
    expect(await service.confirmDirectUpload(UPLOAD, "fr-CA")).toEqual({ status: "refused", message: undefined });
    expect(await service.confirmDirectUpload("nope", "fr-CA")).toEqual({ status: "refused", message: undefined });
    expect(await service.directUploadState("nope", "fr-CA")).toEqual({ status: "refused", message: undefined });
  });
});
