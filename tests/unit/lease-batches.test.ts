import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  acceptance,
  batchRefusalKey,
  boxAt,
  boxesOnPage,
  boxPercent,
  boxTone,
  byAddress,
  centsText,
  checkKey,
  checkQueue,
  collectSteps,
  confirmationProblem,
  confirmedCount,
  type ExtractedField,
  editable,
  extraParty,
  fieldLabel,
  fieldStatusKey,
  fileContentHref,
  groupFields,
  type ImportFile,
  isFieldPath,
  leaseExtractionSchema,
  lineTitleKey,
  MAX_LEASE_BYTES,
  needsLook,
  needsReason,
  nextFileToReview,
  nextToComplete,
  openingBalanceCents,
  orderedFields,
  overlapHref,
  parseLeaseFile,
  payMethods,
  period,
  REVIEW_GROUPS,
  reviewFailureKey,
  reviewPaths,
  reviewRefusalKey,
  type SignatureLine,
  shownPage,
  signatureCropStyle,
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
    const parties = [
      field("tenant_1_name", "EXTRACTED"),
      field("landlord_3_name", "EXTRACTED"),
      field("tenant_3_name", "UNCERTAIN"),
      field("tenant_3_email", "MISSING"),
    ];
    const [, landlords, tenants, term] = REVIEW_GROUPS;
    expect(groupFields(parties, reviewPaths(tenants, parties)).map((one) => one.path)).toEqual([
      "tenant_1_name",
      "tenant_3_name",
      "tenant_3_email",
    ]);
    expect(groupFields(parties, reviewPaths(landlords, parties)).map((one) => one.path)).toEqual(["landlord_3_name"]);
    expect(reviewPaths(term, parties)).toEqual(term.paths);
    expect(nextToComplete(parties)).toEqual({ group: "tenants", path: "tenant_3_name" });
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
    expect(await actions.changeExtractedFieldAction(FILE, { path: "parking", value: "1" })).toEqual({
      status: "invalid",
    });
    const third = answer(200, extraction);
    vi.stubGlobal("fetch", third);
    await actions.changeExtractedFieldAction(FILE, { path: "tenant_3_email", value: "max@example.test" });
    expect(JSON.parse(String((third.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({
      path: "tenant_3_email",
      value: "max@example.test",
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

    const balance = answer(200, { ...check, leaseStatus: "SIGNED" });
    vi.stubGlobal("fetch", balance);
    await actions.confirmImportedLeaseAction(LEASE, {
      statement: true,
      verifiedLines: [],
      openingBalanceCents: 45_000,
      openingDate: "",
    });
    const [, withBalance] = balance.mock.calls[0] as unknown as [URL, RequestInit];
    expect(JSON.parse(String(withBalance.body))).toMatchObject({ openingBalanceCents: 45_000, openingDate: null });
    await actions.confirmImportedLeaseAction(LEASE, {
      statement: true,
      verifiedLines: [],
      openingBalanceCents: 0,
      openingDate: "2027-06-30",
    });
    const [, dated] = balance.mock.calls[1] as unknown as [URL, RequestInit];
    expect(JSON.parse(String(dated.body))).toMatchObject({ openingBalanceCents: 0, openingDate: "2027-06-30" });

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

describe("the review beside the document (FR-PORT-03 section 7, BR-22)", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("goes from one field to complete to the next, by tab, around to the start", () => {
    const fields = [
      field("address", "MISSING", { required: true }),
      field("unit", "EXTRACTED"),
      field("tenant_1_name", "UNCERTAIN", { value: "Alex" }),
      field("rent", "UNCERTAIN", { value: "1", verified: true }),
      field("start_date", "MISSING"),
    ];
    expect(needsLook(fields[0] as ExtractedField)).toBe(true);
    expect(needsLook(fields[3] as ExtractedField)).toBe(false);
    expect(nextToComplete(fields)).toEqual({ group: "dwelling", path: "address" });
    expect(nextToComplete(fields, "address")).toEqual({ group: "tenants", path: "tenant_1_name" });
    expect(nextToComplete(fields, "tenant_1_name")).toEqual({ group: "dwelling", path: "address" });
    expect(nextToComplete(fields, "rent")).toEqual({ group: "dwelling", path: "address" });
    expect(nextToComplete([fields[0] as ExtractedField], "address")).toBeUndefined();
    expect(nextToComplete([field("unit", "EXTRACTED")])).toBeUndefined();
    const second = [field("tenant_2_name", "UNCERTAIN", { value: "Sam" })];
    expect(nextToComplete(second)).toEqual({ group: "tenants", path: "tenant_2_name" });
  });

  it("opens the next file to review: one needing a look first, then a ready one, else none", () => {
    const one = (id: string, state: string) => ({ ...file(state), id }) as ImportFile;
    const files = [one("a", "IMPORTED"), one("b", "READY"), one("c", "NEEDS_REVIEW"), one("d", "FAILED")];
    expect(nextFileToReview(files, "c")).toBe("d");
    expect(nextFileToReview(files, "d")).toBe("c");
    expect(nextFileToReview([one("a", "READY"), one("b", "IMPORTED")], "b")).toBe("a");
    expect(nextFileToReview([one("a", "IMPORTED")], "a")).toBeUndefined();
    expect(nextFileToReview([one("a", "READY")], "zz")).toBe("a");
  });

  it("places the source box on the page image in percent, and names the same-origin addresses", () => {
    const box = { page: 2, x: 100, y: 200, width: 50, height: 10 };
    expect(boxPercent(box, { width: 900, height: 1200 })).toEqual({
      left: "16.67%",
      top: "25.00%",
      width: "8.33%",
      height: "1.25%",
    });
    expect(boxPercent(box, { width: 0, height: 10 })).toBeUndefined();
    expect(boxPercent(box, { width: 10, height: 0 })).toBeUndefined();
    expect(fileContentHref(FILE)).toBe(`/api/bff/imports/file?fileId=${FILE}`);
    expect(fileContentHref(FILE, 3)).toBe(`/api/bff/imports/file?fileId=${FILE}&page=3`);
    expect(confirmedCount({ imported: 5, toConfirm: 2 })).toBe(3);
    expect(confirmedCount({ imported: 1, toConfirm: 2 })).toBe(0);
  });

  it("crops the rendered page to the signature box coordinates", () => {
    expect(
      signatureCropStyle({ page: 4, x: 139, y: 226, width: 110, height: 11 }, { width: 918, height: 1188 }),
    ).toEqual({
      width: "834.55%",
      height: "10800.00%",
      left: "-126.36%",
      top: "-2054.55%",
    });
  });

  it("serves the kept PDF or a page of it, never cached, to the landlord the BFF allows", async () => {
    const { fetchImportFileContent } = await import("@/features/imports/server/lease-files");
    const ok = vi.fn(async () => new Response("%PDF-1.4", { status: 200 }));
    const pdf = await fetchImportFileContent(new URLSearchParams({ fileId: FILE }), ok);
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
    expect(pdf.headers.get("cache-control")).toBe("no-store");
    expect(await pdf.text()).toBe("%PDF-1.4");
    expect(String((ok.mock.calls[0] as unknown[])[0])).toBe(`http://bff.test/pages/imports/files/${FILE}/document`);
    const page = await fetchImportFileContent(new URLSearchParams({ fileId: FILE, page: "2" }), ok);
    expect(page.headers.get("content-type")).toBe("image/png");
    expect(String((ok.mock.calls[1] as unknown[])[0])).toBe(`http://bff.test/pages/imports/files/${FILE}/pages/2`);
    const status = (code: number) => vi.fn(async () => new Response(null, { status: code }));
    for (const code of [403, 404]) {
      expect((await fetchImportFileContent(new URLSearchParams({ fileId: FILE }), status(code))).status).toBe(code);
    }
    expect((await fetchImportFileContent(new URLSearchParams({ fileId: FILE }), status(500))).status).toBe(502);
    const refused: Record<string, string>[] = [
      {},
      { fileId: "x" },
      { fileId: FILE, page: "0" },
      { fileId: FILE, page: "1.5" },
    ];
    for (const query of refused) {
      expect((await fetchImportFileContent(new URLSearchParams(query), ok)).status).toBe(404);
    }
    expect((await fetchImportFileContent(new URLSearchParams({ fileId: FILE, page: "1000" }), ok)).status).toBe(404);
    vi.stubEnv("ESCALIA_BFF_URL", "");
    vi.resetModules();
    const unset = await import("@/features/imports/server/lease-files");
    expect((await unset.fetchImportFileContent(new URLSearchParams({ fileId: FILE }), ok)).status).toBe(404);
  });

  it("has a route that hands the query on", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("%PDF", { status: 200 })),
    );
    const route = await import("@/app/api/bff/imports/file/route");
    const response = await route.GET(new Request(`http://localhost/api/bff/imports/file?fileId=${FILE}`));
    expect(response.status).toBe(200);
  });

  it("BR-22: invites the tenants of the confirmed leases and says how many invitations went out", async () => {
    const actions = await import("@/features/imports/server/lease-batches.actions");
    const sent = answer(200, { sent: 2 });
    vi.stubGlobal("fetch", sent);
    expect(await actions.inviteImportedTenantsAction(BATCH)).toEqual({ status: "done", value: { sent: 2 } });
    expect(String((sent.mock.calls[0] as unknown[])[0])).toContain(`/actions/invite-imported-tenants/${BATCH}`);
    vi.stubGlobal("fetch", problem(404, "imports.batch.not_found"));
    expect((await actions.inviteImportedTenantsAction(BATCH)).status).toBe("refused");
    expect(await actions.inviteImportedTenantsAction("nope")).toEqual({ status: "invalid" });
  });
});

describe("further landlords and tenants", () => {
  it("names the fields of a party beyond the second, up to 20, and lets the landlord change them", () => {
    expect(extraParty("tenant_3_email")).toEqual({ role: "tenant", n: 3, part: "email" });
    expect(extraParty("landlord_20_address")).toEqual({ role: "landlord", n: 20, part: "address" });
    expect(extraParty("landlord_7_phone")?.part).toBe("phone");
    expect(extraParty("landlord_7_name")?.part).toBe("name");
    expect(extraParty("tenant_2_email")).toBeUndefined();
    expect(extraParty("tenant_21_email")).toBeUndefined();
    expect(extraParty("rent")).toBeUndefined();
    expect(isFieldPath("tenant_4_phone")).toBe(true);
    expect(isFieldPath("rent")).toBe(true);
    expect(isFieldPath("tenant_4_language")).toBe(false);
    const t = (key: string, values?: Record<string, string | number>) =>
      values ? `${key}:${JSON.stringify(values)}` : key;
    expect(fieldLabel(t, "tenant_3_email")).toBe(
      'fields.party:{"role":"fields.partyRoles.tenant","n":3,"part":"fields.partyParts.email"}',
    );
    expect(fieldLabel(t, "rent")).toBe("fields.rent");
    expect(fieldLabel(t, "parking")).toBe("parking");
  });
});

describe("ready to collect rent (FR-PORT-03 BR-23, BR-30)", () => {
  it("reads the opening balance typed at confirmation, and writes it back", () => {
    expect(openingBalanceCents("")).toBe(0);
    expect(openingBalanceCents("850")).toBe(85_000);
    expect(openingBalanceCents("120,5")).toBe(12_050);
    expect(openingBalanceCents("1 200.75 $")).toBe(120_075);
    expect(openingBalanceCents("-50")).toBe(-5_000);
    expect(openingBalanceCents("douze")).toBeUndefined();
    expect(centsText(12_050)).toBe("120,50");
    expect(centsText(-5_000)).toBe("-50,00");
    expect(centsText(null)).toBe("0,00");
  });

  it("names the ways to pay a lease ticks, Interac as the electronic transfer", () => {
    expect(payMethods("CASH,ELECTRONIC_TRANSFER")).toEqual(["CASH", "ELECTRONIC_TRANSFER"]);
    expect(payMethods("interac; cheque")).toEqual(["CHEQUE", "ELECTRONIC_TRANSFER"]);
    expect(payMethods("electronic transfer / bitcoin")).toEqual(["ELECTRONIC_TRANSFER"]);
    expect(payMethods(null)).toEqual([]);
  });

  it("marks each step done once the batch, the deposit email and the instructions allow it", () => {
    const counts = { files: 3, imported: 0, toConfirm: 0, ready: 2, needsReview: 1, reading: 0, failed: 0 };
    expect(collectSteps({ counts, depositVerified: false, interacInstructions: false })).toEqual([
      { step: "imported", done: false },
      { step: "confirmed", done: false },
      { step: "depositEmail", done: false },
      { step: "instructions", done: false },
      { step: "invite", done: false },
    ]);
    const imported = { ...counts, imported: 3, toConfirm: 1, ready: 0, needsReview: 0 };
    expect(
      collectSteps({ counts: imported, depositVerified: true, interacInstructions: false }).map((one) => one.done),
    ).toEqual([true, false, true, false, false]);
    expect(
      collectSteps({ counts: { ...imported, toConfirm: 0 }, depositVerified: true, interacInstructions: true }).map(
        (one) => one.done,
      ),
    ).toEqual([true, true, true, true, false]);
  });

  it("lets a slipped e-mail address be named with its likely fix", () => {
    expect(checkKey({ code: "email_slip" })).toBe("checks.email_slip");
  });
});

describe("the combined review: check strip, outlines on the lease, summary (Kevo 2026-12-18)", () => {
  const at = (page: number) => ({ page, x: 10, y: 20, width: 30, height: 8 });
  const fields = [
    field("tenant_1_email", "UNCERTAIN", { value: "alex@gmial.com", source: at(1) }),
    field("address", "MISSING", { required: true }),
    field("unit", "EXTRACTED", { value: "3", source: at(1) }),
    field("rent", "UNCERTAIN", { value: "1550,00", verified: true, source: at(2) }),
    field("tenant_2_name", "UNCERTAIN", { value: "Sam", source: at(1) }),
  ];

  it("walks the values to look at in the order of the tabs, and counts those read", () => {
    expect(orderedFields(fields).map((one) => one.field.path)).toEqual([
      "address",
      "unit",
      "tenant_1_email",
      "tenant_2_name",
      "rent",
    ]);
    const strip = checkQueue(fields, "tenant_1_email");
    expect(strip.queue.map((one) => one.field.path)).toEqual(["address", "tenant_1_email", "tenant_2_name"]);
    expect(strip.at).toBe(1);
    expect(strip.read).toBe(2);
    expect(checkQueue(fields).at).toBe(0);
    expect(checkQueue(fields, "unit").at).toBe(0);
    expect(checkQueue([field("unit", "EXTRACTED", { value: "3" })]).queue).toEqual([]);
  });

  it("keeps the text typed, else marks the value read as verified, else takes nothing", () => {
    const email = fields[0] as ExtractedField;
    expect(acceptance(email, "alex@gmail.com")).toEqual({ path: "tenant_1_email", value: "alex@gmail.com" });
    expect(acceptance(email, "  ")).toEqual({ path: "tenant_1_email", verified: true });
    expect(acceptance(email, undefined)).toEqual({ path: "tenant_1_email", verified: true });
    expect(acceptance(fields[1] as ExtractedField, undefined)).toBeUndefined();
    expect(acceptance(field("unit", "EXTRACTED", { value: "3" }), undefined)).toBeUndefined();
  });

  it("outlines each value on its page, blue in hand, amber to look at, green read, and opens the page in hand", () => {
    expect(boxesOnPage(fields, 1).map((one) => one.path)).toEqual(["tenant_1_email", "unit", "tenant_2_name"]);
    expect(boxesOnPage(fields, 3)).toEqual([]);
    expect(boxTone(fields[0] as ExtractedField, "tenant_1_email")).toBe("current");
    expect(boxTone(fields[0] as ExtractedField, "unit")).toBe("look");
    expect(boxTone(fields[2] as ExtractedField)).toBe("read");
    expect(shownPage(fields, "rent")).toBe(2);
    expect(shownPage(fields, "address")).toBe(1);
    expect(shownPage(fields)).toBe(1);
    expect(shownPage([field("address", "MISSING")])).toBeUndefined();
  });

  it("finds the value under a click on the page image: the smallest box holding it, with a little slack", () => {
    const page = [
      field("address", "EXTRACTED", {
        value: "10 rue Main",
        source: { page: 1, x: 10, y: 20, width: 200, height: 12 },
      }),
      field("unit", "EXTRACTED", { value: "3", source: { page: 1, x: 150, y: 20, width: 20, height: 12 } }),
      field("rent", "EXTRACTED", { value: "1550,00", source: { page: 2, x: 10, y: 20, width: 40, height: 12 } }),
    ];
    // Image pixels are the page's points times 1.5.
    expect(boxAt(page, 1, { x: 30, y: 35 })).toBe("address");
    expect(boxAt(page, 1, { x: 240, y: 35 })).toBe("unit");
    expect(boxAt(page, 1, { x: 12, y: 27 })).toBe("address");
    expect(boxAt(page, 1, { x: 12, y: 27 }, 0)).toBeUndefined();
    expect(boxAt(page, 1, { x: 30, y: 200 })).toBeUndefined();
    expect(boxAt(page, 2, { x: 30, y: 35 })).toBe("rent");
  });
});
