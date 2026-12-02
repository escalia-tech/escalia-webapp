import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  batchRefusalKey,
  type ExtractedField,
  fieldStatusKey,
  groupFields,
  leaseExtractionSchema,
  MAX_LEASE_BYTES,
  parseLeaseFile,
  REVIEW_GROUPS,
  stillReading,
  toComplete,
} from "@/features/imports/schemas/lease-batches.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));

const BATCH = "0197a000-0000-7000-8000-0000000000b1";
const FILE = "0197a000-0000-7000-8000-0000000000f1";
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const problem = (status: number, code: string) =>
  vi.fn(
    async () =>
      new Response(JSON.stringify({ status, code, detail: "Refusé." }), {
        status,
        headers: { "content-type": "application/problem+json" },
      }),
  );

const counts = { files: 1, reading: 1, needsReview: 0, ready: 0, imported: 0, failed: 0, duplicate: 0, skipped: 0 };
const file = (state: string) => ({
  id: FILE,
  batchId: BATCH,
  fileName: "bail.pdf",
  state,
  missing: 0,
  uncertain: 0,
  createdAt: "2027-01-01T10:00:00Z",
});
const batch = { id: BATCH, state: "OPEN", counts, files: [file("READING")], createdAt: "2027-01-01T10:00:00Z" };
const field = (
  path: string,
  status: ExtractedField["status"],
  extra: Partial<ExtractedField> = {},
): ExtractedField => ({
  path,
  status,
  required: false,
  verified: false,
  ...extra,
});

const form = (name: string, size: number) => {
  const data = new FormData();
  data.set("file", new File([new Uint8Array(size)], name));
  return data;
};

describe("a batch of signed leases (FR-PORT-03 BR-1, BR-3, BR-7, BR-14)", () => {
  it("accepts a PDF or a photo of 15 MB at most, and says why another file is refused", () => {
    expect(parseLeaseFile(form("bail.PDF", 10)).ok).toBe(true);
    expect(parseLeaseFile(form("photo.jpeg", 10)).ok).toBe(true);
    expect(parseLeaseFile(new FormData())).toEqual({ ok: false, reason: "file" });
    expect(parseLeaseFile(form("vide.pdf", 0))).toEqual({ ok: false, reason: "file" });
    expect(parseLeaseFile(form("gros.pdf", MAX_LEASE_BYTES + 1))).toEqual({ ok: false, reason: "size" });
    expect(parseLeaseFile(form("photo.heic", 10))).toEqual({ ok: false, reason: "type" });
  });

  it("counts what is left to complete and groups the fields by tab, in the order of the form", () => {
    const fields = [
      field("rent", "UNCERTAIN", { required: true }),
      field("unit", "MISSING", { required: true }),
      field("city", "MISSING"),
      field("address", "EXTRACTED", { value: "10 rue Main", required: true }),
      field("due_day", "UNCERTAIN", { verified: true }),
    ];
    expect(toComplete(fields)).toBe(2);
    expect(fields.map(fieldStatusKey)).toEqual([
      "field.uncertain",
      "field.required",
      "field.missing",
      "field.read",
      "field.uncertain",
    ]);
    expect(groupFields(fields, REVIEW_GROUPS[0].paths).map((one) => one.path)).toEqual(["address", "unit", "city"]);
    expect(
      leaseExtractionSchema.parse({
        fileId: FILE,
        batchId: BATCH,
        fileName: "b.pdf",
        state: "READY",
        formRecognized: true,
        fields,
      }).fields,
    ).toHaveLength(5);
  });

  it("keeps refreshing while a file is being read, and translates the core's refusals", () => {
    expect(stillReading({ files: [file("UPLOADED")] as never })).toBe(true);
    expect(stillReading({ files: [file("READY"), file("FAILED")] as never })).toBe(false);
    expect(batchRefusalKey("imports.batch.full")).toBe("full");
    expect(batchRefusalKey("imports.other")).toBeUndefined();
    expect(batchRefusalKey(undefined)).toBeUndefined();
  });
});

describe("the lease batch pages and actions", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reads the batches, a batch and what was read from a file", async () => {
    const service = await import("@/features/imports/server/lease-batches.service");
    vi.stubGlobal(
      "fetch",
      answer(200, { items: [{ id: BATCH, state: "OPEN", counts, createdAt: "2027-01-01T10:00:00Z" }] }),
    );
    expect((await service.fetchLeaseBatches("fr-CA")).items).toHaveLength(1);
    const one = answer(200, batch);
    vi.stubGlobal("fetch", one);
    expect((await service.fetchLeaseBatch(BATCH, "fr-CA")).files[0]?.state).toBe("READING");
    expect(String((one.mock.calls[0] as unknown[])[0])).toContain(`/pages/imports/batches/${BATCH}`);
    vi.stubGlobal(
      "fetch",
      answer(200, {
        fileId: FILE,
        batchId: BATCH,
        fileName: "b.pdf",
        state: "FAILED",
        failure: "ENCRYPTED_PDF",
        formRecognized: false,
        fields: [],
      }),
    );
    expect((await service.fetchLeaseExtraction(FILE, "fr-CA")).failure).toBe("ENCRYPTED_PDF");
  });

  it("opens a batch, or says the core refused it", async () => {
    const actions = await import("@/features/imports/server/lease-batches.actions");
    vi.stubGlobal("fetch", answer(201, batch));
    expect(await actions.openLeaseBatchAction()).toEqual({ status: "done", batchId: BATCH });
    vi.stubGlobal("fetch", answer(201, { odd: true }));
    expect((await actions.openLeaseBatchAction()).status).toBe("refused");
    vi.stubGlobal("fetch", problem(404, "imports.batch.not_found"));
    expect((await actions.openLeaseBatchAction()).status).toBe("refused");
  });

  it("sends one lease, refuses a bad id or file before calling, and relays the core's refusal", async () => {
    const actions = await import("@/features/imports/server/lease-batches.actions");
    const sent = answer(201, file("READING"));
    vi.stubGlobal("fetch", sent);
    const done = await actions.sendLeaseFileAction(BATCH, form("bail.pdf", 10));
    expect(done.status === "done" && done.file.state).toBe("READING");
    expect(String((sent.mock.calls[0] as unknown[])[0])).toContain(`/actions/upload-lease-batch/${BATCH}`);
    expect(await actions.sendLeaseFileAction("nope", form("bail.pdf", 10))).toEqual({
      status: "invalid",
      reason: "id",
    });
    expect(await actions.sendLeaseFileAction(BATCH, form("a.txt", 10))).toEqual({ status: "invalid", reason: "type" });
    vi.stubGlobal("fetch", problem(400, "imports.batch.full"));
    const full = await actions.sendLeaseFileAction(BATCH, form("bail.pdf", 10));
    expect(full.status === "refused" && full.reason).toBe("full");
    vi.stubGlobal("fetch", answer(201, { odd: true }));
    expect((await actions.sendLeaseFileAction(BATCH, form("bail.pdf", 10))).status).toBe("refused");
  });
});
