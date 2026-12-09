import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  applicantFileSchema,
  applicationProblem,
  editable,
  isToken,
  missing,
  ordered,
  parseDecision,
  parseDocument,
  parseDraft,
  parseHold,
  parseNote,
  parseRetention,
  parseStart,
  refusalMessage,
} from "@/features/applications/schemas/applications.schema";

const jar = new Map<string, string>();
const set = vi.fn((name: string, value: string, _options: unknown) => jar.set(name, value));
const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => {
    if (name === "XSRF-TOKEN") return { value: "tok" };
    return jar.has(name) ? { value: jar.get(name) } : undefined;
  },
  set,
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
const env = { bffBaseUrl: "http://bff.test" as string | undefined, nodeEnv: "test" };
vi.mock("@/server/config/env", () => ({ getServerEnv: () => env }));

const ID = "0197a000-0000-7000-8000-0000000000a1";
const DOC = "0197a000-0000-7000-8000-0000000000a2";
const LISTING = "0197a000-0000-7000-8000-0000000000d1";
const TOKEN = "t".repeat(32);
const answer = (status: number, body: unknown) =>
  vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify(body), { status }));
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
};
const empty: { coApplicants: []; proofKinds: [] } = { coApplicants: [], proofKinds: [] };
const FILE = {
  id: ID,
  listingSlug: "abcdefghij",
  listingTitle: "Beau 4½",
  state: "DRAFT",
  emailVerified: true,
  applicant: { name: "Alex", email: "alex@example.com", language: "fr", primary: true },
  draft: { coApplicants: [], proofKinds: [] },
  documents: [],
  consents: [],
  consentTexts: [],
  waitlistRequested: false,
  retentionDays: 30,
};

beforeEach(() => {
  jar.clear();
  set.mockClear();
  revalidatePath.mockClear();
  vi.unstubAllGlobals();
});

describe("FR-APP-02 BR-11: starting without an account", () => {
  it("asks only a name, an email, an optional phone and the language", () => {
    expect(parseStart(form({ name: "Alex", email: "alex@example.com", language: "fr" }))).toEqual({
      ok: true,
      body: { name: "Alex", email: "alex@example.com", phone: null, language: "fr" },
    });
    expect(parseStart(form({ name: "", email: "a@b.c", language: "fr" }))).toEqual({ ok: false, reason: "name" });
    expect(parseStart(form({ name: "A", email: "nope", language: "fr" }))).toEqual({ ok: false, reason: "email" });
    expect(parseStart(form({ name: "A", email: "a@b.c", phone: "1".repeat(31), language: "fr" }))).toEqual({
      ok: false,
      reason: "phone",
    });
    expect(parseStart(form({ name: "A", email: "a@b.c", language: "de" }))).toEqual({ ok: false, reason: "language" });
  });

  it("recognizes a link token", () => {
    expect(isToken(TOKEN)).toBe(true);
    expect(isToken("short")).toBe(false);
  });
});

describe("FR-APP-02 BR-1, BR-2: the form carries its own fields only", () => {
  it("keeps a partial draft and drops what does not apply", () => {
    const parsed = parseDraft({
      ...empty,
      moveInDate: "2027-07-01",
      adultsCount: 2,
      pets: false,
      petType: "chat",
      proofKinds: ["RENT_PAYMENT", "RENT_PAYMENT"],
      reference: { name: "Jeanne", contact: "514-555-0199" },
      coApplicants: [
        { name: " Sam ", email: "", phone: "", language: "fr" },
        { name: "", language: "en" },
      ],
    });
    expect(parsed).toEqual({
      ok: true,
      body: expect.objectContaining({
        petType: null,
        proofKinds: ["RENT_PAYMENT"],
        reference: null,
        coApplicants: [{ name: "Sam", email: null, phone: null, language: "fr" }],
      }),
    });
  });

  it("refuses what is out of bounds", () => {
    expect(parseDraft({ ...empty, moveInDate: "01/07/2027" })).toEqual({ ok: false, reason: "moveInDate" });
    expect(parseDraft({ ...empty, adultsCount: 11 })).toEqual({ ok: false, reason: "adultsCount" });
    expect(parseDraft({ ...empty, currentSince: "x" })).toEqual({ ok: false, reason: "currentSince" });
    expect(parseDraft({ ...empty, message: "x".repeat(1001) })).toEqual({ ok: false, reason: "message" });
    expect(parseDraft({ ...empty, pets: true, petType: "x".repeat(61) })).toEqual({ ok: false, reason: "petType" });
    expect(parseDraft({ ...empty, currentAddress: "x".repeat(301) })).toEqual({ ok: false, reason: "address" });
    expect(parseDraft({ ...empty, phone: "1".repeat(31) })).toEqual({ ok: false, reason: "phone" });
    const four = Array.from({ length: 4 }, (_, i) => ({ name: `P${i}`, language: "fr" as const }));
    expect(parseDraft({ ...empty, coApplicants: four })).toEqual({ ok: false, reason: "coApplicants" });
    expect(
      parseDraft({ ...empty, proofKinds: ["LANDLORD_REFERENCE"], reference: { name: "Jeanne", contact: "" } }),
    ).toEqual({ ok: false, reason: "reference" });
    expect(parseDraft({ ...empty, proofKinds: ["GUARANTOR"], guarantor: { name: "", contact: "x" } })).toEqual({
      ok: false,
      reason: "guarantor",
    });
  });

  it("says what is missing before sending, in the form's order", () => {
    const base = { documents: [] };
    expect(missing({ ...base, draft: { ...empty } })).toBe("moveInDate");
    expect(missing({ ...base, draft: { ...empty, moveInDate: "2027-07-01" } })).toBe("adultsCount");
    const dated = { ...empty, moveInDate: "2027-07-01", adultsCount: 1 };
    expect(missing({ ...base, draft: dated })).toBe("proofKinds");
    expect(missing({ ...base, draft: { ...dated, proofKinds: ["LANDLORD_REFERENCE"] } })).toBe("reference");
    expect(missing({ ...base, draft: { ...dated, proofKinds: ["GUARANTOR"] } })).toBe("guarantor");
    expect(missing({ ...base, draft: { ...dated, proofKinds: ["RENT_PAYMENT"] } })).toBe("documents");
    expect(
      missing({
        draft: { ...dated, proofKinds: ["RENT_PAYMENT"] },
        documents: [{ id: DOC, proofKind: "RENT_PAYMENT", fileName: "a.pdf", addedAt: "2027-01-01T00:00:00Z" }],
      }),
    ).toBeUndefined();
  });

  it("lets the applicant edit until the decision", () => {
    expect(editable("DRAFT")).toBe(true);
    expect(editable("UNDER_REVIEW")).toBe(true);
    expect(editable("ACCEPTED")).toBe(false);
  });
});

describe("FR-APP-02 BR-4: proof files", () => {
  it("accepts a PDF, a JPEG or a PNG of at most 10 MB for a proof with files", () => {
    const ok = new FormData();
    ok.set("file", new File([new Uint8Array([1])], "a.pdf", { type: "application/pdf" }));
    ok.set("proofKind", "RENT_PAYMENT");
    expect(parseDocument(ok).ok).toBe(true);
    const gif = new FormData();
    gif.set("file", new File([new Uint8Array([1])], "a.gif", { type: "image/gif" }));
    gif.set("proofKind", "RENT_PAYMENT");
    expect(parseDocument(gif)).toEqual({ ok: false, reason: "fileType" });
    const reference = new FormData();
    reference.set("file", new File([new Uint8Array([1])], "a.pdf", { type: "application/pdf" }));
    reference.set("proofKind", "LANDLORD_REFERENCE");
    expect(parseDocument(reference)).toEqual({ ok: false, reason: "proofKinds" });
    const big = new FormData();
    big.set("file", new File([new Uint8Array(10 * 1024 * 1024 + 1)], "a.pdf", { type: "application/pdf" }));
    big.set("proofKind", "INCOME_ATTESTATION");
    expect(parseDocument(big)).toEqual({ ok: false, reason: "fileSize" });
    expect(parseDocument(new FormData())).toEqual({ ok: false, reason: "file" });
  });
});

describe("the landlord's forms", () => {
  it("BR-7: a decline needs a reason from the list", () => {
    expect(parseDecision(form({ decision: "ACCEPTED", reason: "NEGATIVE_REFERENCE" }))).toEqual({
      ok: true,
      body: { decision: "ACCEPTED", reason: null },
    });
    expect(parseDecision(form({ decision: "DECLINED" }))).toEqual({ ok: false, reason: "reason" });
    expect(parseDecision(form({ decision: "DECLINED", reason: "INSUFFICIENT_PROOF" }))).toEqual({
      ok: true,
      body: { decision: "DECLINED", reason: "INSUFFICIENT_PROOF" },
    });
    expect(parseDecision(form({ decision: "MAYBE" }))).toEqual({ ok: false, reason: "decision" });
  });

  it("notes, holds and the retention setting are bounded", () => {
    expect(parseNote(form({ text: "Appel fait", purpose: "REFERENCE_CHECK" }))).toEqual({
      ok: true,
      body: { text: "Appel fait", purpose: "REFERENCE_CHECK" },
    });
    expect(parseNote(form({ text: "x", purpose: "" }))).toEqual({ ok: true, body: { text: "x", purpose: null } });
    expect(parseNote(form({ text: "" }))).toEqual({ ok: false, reason: "note" });
    expect(parseHold(form({ reason: "Plainte au TAL" }))).toEqual({ ok: true, body: { reason: "Plainte au TAL" } });
    expect(parseHold(form({ reason: "" }))).toEqual({ ok: false, reason: "hold" });
    expect(parseRetention(form({ retentionDays: "6" }))).toEqual({ ok: false, reason: "days" });
    expect(parseRetention(form({ retentionDays: "90" }))).toEqual({ ok: true, body: { retentionDays: 90 } });
  });

  it("lists the applications waiting for a decision first, oldest first", () => {
    const item = (id: string, state: "SUBMITTED" | "DECLINED", submittedAt: string) => ({
      id,
      name: id,
      proofKinds: [],
      state,
      submittedAt,
      consents: [],
    });
    expect(
      ordered([
        item("c", "DECLINED", "2027-01-01"),
        item("b", "SUBMITTED", "2027-01-03"),
        item("a", "SUBMITTED", "2027-01-02"),
      ]).map((one) => one.id),
    ).toEqual(["a", "b", "c"]);
  });

  it("explains a problem by its key or by the core's sentence", () => {
    expect(applicationProblem({ status: "done" })).toBeUndefined();
    expect(applicationProblem({ status: "invalid", reason: "days" })).toBe("days");
    expect(applicationProblem({ status: "refused", message: "Non." })).toBe("refused");
    expect(refusalMessage({ status: "refused", message: "Non." })).toBe("Non.");
    expect(refusalMessage({ status: "done" })).toBeUndefined();
  });
});

describe("the applicant's link token travels in a cookie, then a header", () => {
  it("verifies the link, keeps the token httpOnly, and sends it to the BFF on each call", async () => {
    const { openApplication, fetchMyApplication, saveApplication } = await import(
      "@/features/applications/server/applications.service"
    );
    const verify = answer(200, FILE);
    vi.stubGlobal("fetch", verify);
    const opened = await openApplication(ID, TOKEN, "fr-CA");
    expect(opened.status).toBe("done");
    expect(opened.file?.listingTitle).toBe("Beau 4½");
    expect(String(verify.mock.calls[0]?.[0])).toBe(`http://bff.test/actions/public/verify-application/${ID}`);
    expect(set).toHaveBeenCalledWith(
      `escalia_app_${ID.replaceAll("-", "")}`,
      TOKEN,
      expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/" }),
    );

    const read = answer(200, FILE);
    vi.stubGlobal("fetch", read);
    expect((await fetchMyApplication(ID, "fr-CA"))?.id).toBe(ID);
    const init = read.mock.calls[0]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>)["x-application-token"]).toBe(TOKEN);

    const save = answer(200, FILE);
    vi.stubGlobal("fetch", save);
    expect((await saveApplication(ID, { ...empty, adultsCount: 1 }, "fr-CA")).status).toBe("done");
    const saved = save.mock.calls[0]?.[1] as RequestInit;
    expect((saved.headers as Record<string, string>)["x-application-token"]).toBe(TOKEN);
  });

  it("a wrong link is a refusal and keeps no cookie; no cookie means no file", async () => {
    const { openApplication, fetchMyApplication, submitApplication } = await import(
      "@/features/applications/server/applications.service"
    );
    vi.stubGlobal("fetch", answer(404, { code: "screening.application.not_found", detail: "Introuvable." }));
    expect(await openApplication(ID, TOKEN, "fr-CA")).toEqual({
      status: "refused",
      message: "Introuvable.",
      code: "screening.application.not_found",
    });
    expect(set).not.toHaveBeenCalled();
    expect(await fetchMyApplication(ID, "fr-CA")).toBeUndefined();
    expect(await submitApplication(ID, "fr-CA")).toEqual({ status: "invalid", reason: "session" });
    expect(await openApplication("nope", TOKEN, "fr-CA")).toEqual({ status: "invalid", reason: "id" });
  });

  it("starting relays the form and returns no data", async () => {
    const { startApplication } = await import("@/features/applications/server/applications.service");
    const start = answer(202, { applicationId: ID });
    vi.stubGlobal("fetch", start);
    expect(
      await startApplication("abcdefghij", form({ name: "Alex", email: "alex@example.com", language: "fr" }), "fr-CA"),
    ).toEqual({ status: "done" });
    expect(String(start.mock.calls[0]?.[0])).toBe("http://bff.test/actions/public/start-application/abcdefghij");
    expect(await startApplication("BAD", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
  });
});

describe("the landlord's section", () => {
  it("reads the list and the detail, and decides", async () => {
    const service = await import("@/features/applications/server/applications.service");
    vi.stubGlobal(
      "fetch",
      answer(200, {
        listingId: LISTING,
        listingTitle: "Beau 4½",
        listingState: "PUBLISHED",
        items: [],
        openCount: 0,
        retentionDays: 30,
      }),
    );
    expect((await service.fetchApplications(LISTING, "fr-CA"))?.retentionDays).toBe(30);
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await service.fetchApplications(LISTING, "fr-CA")).toBeUndefined();
    const detail = { id: ID, listingId: LISTING, listingTitle: "Beau 4½", state: "DECLINED", applicants: [] };
    const decide = answer(200, detail);
    vi.stubGlobal("fetch", decide);
    const decided = await service.decide(ID, form({ decision: "DECLINED", reason: "INSUFFICIENT_PROOF" }), "fr-CA");
    expect(decided.detail?.state).toBe("DECLINED");
    const sent = decide.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(JSON.parse(String(sent?.body))).toEqual({
      decision: "DECLINED",
      reason: "INSUFFICIENT_PROOF",
    });
    expect(await service.decide(ID, form({ decision: "DECLINED" }), "fr-CA")).toEqual({
      status: "invalid",
      reason: "reason",
    });
  });

  it("prepares the lease and returns its id", async () => {
    const service = await import("@/features/applications/server/applications.service");
    vi.stubGlobal("fetch", answer(201, { leaseId: LISTING }));
    expect(await service.prepareLease(ID, "fr-CA")).toEqual({ status: "done", leaseId: LISTING });
  });

  it("serves a proof as a stamped PDF, never cached, and relays a missing consent as 403", async () => {
    const { fetchApplicationDocument } = await import("@/features/applications/server/application-document");
    const params = new URLSearchParams({ application: ID, document: DOC });
    const pdf = vi.fn(async () => new Response("%PDF", { status: 200 }));
    const ok = await fetchApplicationDocument(params, pdf as unknown as typeof fetch);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(String((pdf.mock.calls as unknown[][])[0]?.[0])).toBe(
      `http://bff.test/pages/applications/${ID}/documents/${DOC}`,
    );
    const refused = await fetchApplicationDocument(
      params,
      (async () => new Response(null, { status: 403 })) as unknown as typeof fetch,
    );
    expect(refused.status).toBe(403);
    expect((await fetchApplicationDocument(new URLSearchParams({ application: "x" }))).status).toBe(404);
  });
});

it("the file schema reads the core's ApplicantFile", () => {
  expect(applicantFileSchema.parse(FILE).retentionDays).toBe(30);
});
