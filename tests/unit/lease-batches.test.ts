import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  batchRefusalKey,
  byAddress,
  checkKey,
  confirmationProblem,
  type ExtractedField,
  editable,
  fieldStatusKey,
  groupFields,
  type ImportFile,
  leaseExtractionSchema,
  lineTitleKey,
  MAX_LEASE_BYTES,
  needsReason,
  overlapHref,
  parseLeaseFile,
  period,
  REVIEW_GROUPS,
  reviewFailureKey,
  reviewRefusalKey,
  type SignatureLine,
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

const counts = {
  files: 1,
  toConfirm: 0,
  reading: 1,
  needsReview: 0,
  ready: 0,
  imported: 0,
  failed: 0,
  duplicate: 0,
  skipped: 0,
};
const file = (state: string) => ({
  id: FILE,
  batchId: BATCH,
  fileName: "bail.pdf",
  state,
  missing: 0,
  uncertain: 0,
  blocking: 0,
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
  corrected: false,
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
        checks: [{ level: "BLOCK", code: "overlap", overlap: { fileId: FILE, tenant: "Sam" } }],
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
        checks: [],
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

describe("the review of a file (FR-PORT-03 BR-12 to BR-15)", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
  });
  afterEach(() => vi.unstubAllGlobals());

  const extraction = {
    fileId: FILE,
    batchId: BATCH,
    fileName: "b.pdf",
    state: "READY",
    formRecognized: true,
    fields: [field("rent", "EXTRACTED", { value: "1250", corrected: true, extractedValue: "125" })],
    checks: [],
  };
  const done = { ...batch, state: "DONE", files: [{ ...file("IMPORTED"), leaseId: FILE }] };

  it("names each check, the period of an overlap, and groups the files by address", () => {
    expect(checkKey({ code: "overlap" })).toBe("checks.overlap");
    expect(checkKey({ code: "lease.unit.taken" })).toBe("checks.refused");
    expect(checkKey({ code: "overlap_lease" })).toBe("checks.overlap_lease");
    expect(checkKey({ code: "no_contact" })).toBe("checks.no_contact");
    expect(overlapHref({ leaseId: "l1", fileId: null })).toBe("/leases/l1");
    expect(overlapHref({ fileId: "f1" })).toBe("/imports/leases/files/f1");
    expect(overlapHref({})).toBeUndefined();
    expect(period({ startDate: "2027-07-01", endDate: "2028-06-30" })).toBe("2027-07-01 – 2028-06-30");
    expect(period({ startDate: null })).toBe("? – ?");
    expect(editable("FAILED")).toBe(true);
    expect(editable("IMPORTED")).toBe(false);
    const a = { ...file("READY"), id: "a", address: "10 rue Main" } as ImportFile;
    const b = { ...file("READY"), id: "b" } as ImportFile;
    const c = { ...file("READY"), id: "c", address: "10 rue Main" } as ImportFile;
    expect(byAddress([a, b, c]).map((group) => [group.address, group.files.map((one) => one.id)])).toEqual([
      ["10 rue Main", ["a", "c"]],
      [undefined, ["b"]],
    ]);
    expect(reviewRefusalKey("imports.file.closed")).toBe("closed");
    expect(reviewRefusalKey("imports.other")).toBeUndefined();
    expect(reviewRefusalKey(undefined)).toBeUndefined();
    expect(reviewFailureKey({ status: "refused", reason: "notFailed" })).toBe("reviewRefusals.notFailed");
    expect(reviewFailureKey({ status: "refused" })).toBe("refused");
    expect(reviewFailureKey({ status: "invalid" })).toBe("refused");
  });

  it("types a value or ticks it verified, and refuses a bad id or field before calling", async () => {
    const actions = await import("@/features/imports/server/lease-batches.actions");
    const typed = answer(200, extraction);
    vi.stubGlobal("fetch", typed);
    const outcome = await actions.changeExtractedFieldAction(FILE, { path: "rent", value: " 1250 " });
    expect(outcome.status === "done" && outcome.value.fields[0]?.corrected).toBe(true);
    const [url, init] = typed.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(url)).toContain(`/actions/set-extracted-field/${FILE}`);
    expect(JSON.parse(String(init.body))).toEqual({ path: "rent", value: "1250" });
    const cleared = answer(200, extraction);
    vi.stubGlobal("fetch", cleared);
    await actions.changeExtractedFieldAction(FILE, { path: "unit", value: "  " });
    expect(JSON.parse(String((cleared.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({
      path: "unit",
      value: null,
    });
    const ticked = answer(200, extraction);
    vi.stubGlobal("fetch", ticked);
    await actions.changeExtractedFieldAction(FILE, { path: "rent", verified: true });
    expect(String((ticked.mock.calls[0] as unknown[])[0])).toContain(`/actions/verify-extracted-field/${FILE}`);
    expect(await actions.changeExtractedFieldAction("nope", { path: "rent", value: "1" })).toEqual({
      status: "invalid",
    });
    expect(await actions.changeExtractedFieldAction(FILE, { path: "pets", value: "1" })).toEqual({
      status: "invalid",
    });
    vi.stubGlobal("fetch", problem(422, "imports.file.closed"));
    const closed = await actions.changeExtractedFieldAction(FILE, { path: "rent", value: "1" });
    expect(closed.status === "refused" && closed.reason).toBe("closed");
    vi.stubGlobal("fetch", answer(200, { odd: true }));
    expect((await actions.changeExtractedFieldAction(FILE, { path: "rent", value: "1" })).status).toBe("refused");
  });

  it("sets a file aside, reads it again, and imports the ready leases", async () => {
    const actions = await import("@/features/imports/server/lease-batches.actions");
    const skipped = answer(200, file("SKIPPED"));
    vi.stubGlobal("fetch", skipped);
    expect((await actions.skipImportFileAction(FILE)).status).toBe("done");
    expect(String((skipped.mock.calls[0] as unknown[])[0])).toContain(`/actions/skip-import-file/${FILE}`);
    const retried = answer(200, file("READING"));
    vi.stubGlobal("fetch", retried);
    expect((await actions.retryImportFileAction(FILE)).status).toBe("done");
    expect(String((retried.mock.calls[0] as unknown[])[0])).toContain(`/actions/retry-import-file/${FILE}`);
    vi.stubGlobal("fetch", problem(422, "imports.file.not_failed"));
    const refused = await actions.retryImportFileAction(FILE);
    expect(refused.status === "refused" && refused.reason).toBe("notFailed");
    const created = answer(200, done);
    vi.stubGlobal("fetch", created);
    const result = await actions.importReadyLeasesAction(BATCH);
    expect(result.status === "done" && result.value.files[0]?.leaseId).toBe(FILE);
    expect(String((created.mock.calls[0] as unknown[])[0])).toContain(`/actions/import-ready-leases/${BATCH}`);
    expect(await actions.skipImportFileAction("nope")).toEqual({ status: "invalid" });
    expect(await actions.retryImportFileAction("nope")).toEqual({ status: "invalid" });
    expect(await actions.importReadyLeasesAction("nope")).toEqual({ status: "invalid" });
  });
});

describe("the confirmation of an imported lease (FR-PORT-03 BR-16 to BR-20)", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
  });
  afterEach(() => vi.unstubAllGlobals());

  const LEASE = "0197a000-0000-7000-8000-0000000000a1";
  const line = (label: string, verdict: SignatureLine["verdict"]): SignatureLine => ({
    label,
    role: label.startsWith("TENANT") ? "TENANT" : "LANDLORD",
    rank: 1,
    verdict,
  });
  const check = {
    leaseId: LEASE,
    fileId: FILE,
    leaseStatus: "RECORDED",
    lines: [line("LANDLORD_1", "MARK"), line("TENANT_1", "UNSURE")],
    confirmable: false,
  };

  it("needs a reason unless every line is detected or verified by eye, and checks the form before sending", () => {
    const lines = [line("LANDLORD_1", "MARK"), line("TENANT_1", "UNSURE")];
    expect(needsReason(lines, [])).toBe(true);
    expect(needsReason(lines, ["TENANT_1"])).toBe(false);
    expect(needsReason([line("TENANT_1", "EMPTY")], ["TENANT_1"])).toBe(true);
    expect(needsReason([], [])).toBe(true);
    expect(lineTitleKey(lines[1] as SignatureLine)).toBe("lineRoles.TENANT");
    expect(confirmationProblem({ statement: false, verifiedLines: [] })).toBe("statement");
    expect(confirmationProblem({ statement: true, verifiedLines: [], reason: "OTHER", reasonText: " court " })).toBe(
      "reasonText",
    );
    expect(confirmationProblem({ statement: true, verifiedLines: [], reason: "OTHER" })).toBe("reasonText");
    expect(confirmationProblem({ statement: true, verifiedLines: [], reason: "PAPER_COPY_KEPT" })).toBeUndefined();
    expect(reviewRefusalKey("imports.signatures.missing")).toBe("signaturesMissing");
    expect(
      leaseExtractionSchema.parse({
        fileId: FILE,
        batchId: BATCH,
        fileName: "b.pdf",
        state: "IMPORTED",
        formRecognized: true,
        fields: [],
        checks: [],
      }).signatures,
    ).toEqual([]);
  });

  it("reads the panel, confirms one lease or the whole batch, and relays the core's refusal", async () => {
    const service = await import("@/features/imports/server/lease-batches.service");
    const actions = await import("@/features/imports/server/lease-batches.actions");
    const read = answer(200, check);
    vi.stubGlobal("fetch", read);
    expect((await service.fetchSignatureCheck(LEASE, "fr-CA")).lines).toHaveLength(2);
    expect(String((read.mock.calls[0] as unknown[])[0])).toContain(`/pages/imports/leases/${LEASE}/signatures`);

    const confirmed = answer(200, { ...check, leaseStatus: "SIGNED", confirmedAt: "2027-07-01T10:00:00Z" });
    vi.stubGlobal("fetch", confirmed);
    const outcome = await actions.confirmImportedLeaseAction(LEASE, {
      statement: true,
      verifiedLines: ["TENANT_1"],
      reasonText: "ignored",
    });
    expect(outcome.status === "done" && outcome.value.leaseStatus).toBe("SIGNED");
    const [url, init] = confirmed.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toContain(`/actions/confirm-imported-lease/${LEASE}`);
    expect(JSON.parse(String(init.body))).toEqual({
      statement: true,
      verifiedLines: ["TENANT_1"],
      reason: null,
      reasonText: null,
    });

    const anyway = answer(200, { ...check, leaseStatus: "SIGNED", reason: "OTHER", reasonText: "Signé au bureau" });
    vi.stubGlobal("fetch", anyway);
    await actions.confirmImportedLeaseAction(LEASE, {
      statement: true,
      verifiedLines: [],
      reason: "OTHER",
      reasonText: "  Signé au bureau ",
    });
    const [, sent] = anyway.mock.calls[0] as unknown as [URL, RequestInit];
    expect(JSON.parse(String(sent.body))).toMatchObject({ reason: "OTHER", reasonText: "Signé au bureau" });
    await actions.confirmImportedLeaseAction(LEASE, {
      statement: true,
      verifiedLines: [],
      reason: "OTHER",
      reasonText: "   ",
    });

    vi.stubGlobal("fetch", problem(422, "imports.signatures.missing"));
    const refused = await actions.confirmImportedLeaseAction(LEASE, { statement: true, verifiedLines: [] });
    expect(refused.status === "refused" && refused.reason).toBe("signaturesMissing");
    const unsent = vi.fn();
    vi.stubGlobal("fetch", unsent);
    const unticked = await actions.confirmImportedLeaseAction(LEASE, { statement: false, verifiedLines: [] });
    expect(unticked.status === "refused" && unticked.reason).toBe("statement");
    expect(await actions.confirmImportedLeaseAction("nope", { statement: true, verifiedLines: [] })).toEqual({
      status: "invalid",
    });
    expect(unsent).not.toHaveBeenCalled();

    const all = answer(200, { ...batch, counts: { ...counts, toConfirm: 0 } });
    vi.stubGlobal("fetch", all);
    expect((await actions.confirmImportedLeasesAction(BATCH)).status).toBe("done");
    expect(String((all.mock.calls[0] as unknown[])[0])).toContain(`/actions/confirm-imported-leases/${BATCH}`);
    expect(await actions.confirmImportedLeasesAction("nope")).toEqual({ status: "invalid" });
  });
});
