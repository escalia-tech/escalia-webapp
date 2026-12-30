import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  applicantFileSchema,
  applicationDetailSchema,
  applicationProblem,
  editable,
  isToken,
  missing,
  ordered,
  parseAttach,
  parseDecision,
  parseDocument,
  parseDraft,
  parseHold,
  parseNote,
  parseRetention,
  parseStart,
  refusalMessage,
  shareActive,
  withPeriod,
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
        { name: " Sam ", email: "", phone: " 514-555-0101 ", language: "fr" },
        { name: "", language: "en" },
      ],
    });
    expect(parsed).toEqual({
      ok: true,
      body: expect.objectContaining({
        petType: null,
        proofKinds: ["RENT_PAYMENT"],
        reference: null,
        coApplicants: [{ name: "Sam", email: null, phone: "514-555-0101", language: "fr" }],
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
    const unreachable = [{ name: "Sam", email: " ", phone: "", language: "fr" as const }];
    expect(parseDraft({ ...empty, coApplicants: unreachable })).toEqual({ ok: false, reason: "coApplicants" });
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
    vi.stubGlobal(
      "fetch",
      answer(404, { code: "screening.application.not_found", detail: "Candidature introuvable." }),
    );
    expect(await openApplication(ID, TOKEN, "fr-CA")).toEqual({
      status: "refused",
      message: "Candidature introuvable.",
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

  it("relays every landlord action, and reads a refusal or an unreadable answer", async () => {
    const service = await import("@/features/applications/server/applications.service");
    const detail = { id: ID, listingId: LISTING, listingTitle: "Beau 4½", state: "ACCEPTED", applicants: [] };
    vi.stubGlobal("fetch", answer(200, detail));
    expect((await service.fetchApplication(ID, "fr-CA"))?.state).toBe("ACCEPTED");
    expect((await service.addNote(ID, form({ text: "Dossier complet" }), "fr-CA")).status).toBe("done");
    expect((await service.setHold(ID, form({ reason: "Litige en cours" }), "fr-CA")).status).toBeDefined();
    expect((await service.releaseHold(ID, "fr-CA")).detail?.id).toBe(ID);
    expect((await service.requestWaitlist(ID, "fr-CA")).status).toBe("done");
    expect((await service.declineRemaining(LISTING, "fr-CA")).status).toBe("done");
    vi.stubGlobal("fetch", answer(200, { unexpected: true }));
    expect(await service.releaseHold(ID, "fr-CA")).toEqual({ status: "done" });
    expect(await service.prepareLease(ID, "fr-CA")).toEqual({ status: "done" });
    vi.stubGlobal("fetch", answer(200, { retentionDays: 45 }));
    expect(await service.fetchRetentionDays("fr-CA")).toBe(45);
    expect((await service.saveRetentionDays(form({ retentionDays: "45" }), "fr-CA")).status).toBeDefined();
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await service.fetchApplication(ID, "fr-CA")).toBeUndefined();
    expect(await service.fetchRetentionDays("fr-CA")).toBeUndefined();
    vi.stubGlobal(
      "fetch",
      answer(422, {
        code: "screening.application.state",
        detail: "Cette candidature n'est pas dans l'état voulu pour cette action.",
      }),
    );
    expect((await service.requestWaitlist(ID, "fr-CA")).status).toBe("refused");
    expect((await service.prepareLease(ID, "fr-CA")).status).toBe("refused");
    for (const call of [
      () => service.fetchApplication("nope", "fr-CA"),
      () => service.fetchApplications("nope", "fr-CA"),
      () => service.decide("nope", form({}), "fr-CA"),
      () => service.addNote("nope", form({}), "fr-CA"),
      () => service.setHold("nope", form({}), "fr-CA"),
      () => service.releaseHold("nope", "fr-CA"),
      () => service.requestWaitlist("nope", "fr-CA"),
      () => service.declineRemaining("nope", "fr-CA"),
      () => service.prepareLease("nope", "fr-CA"),
    ]) {
      const result = await call();
      expect(result === undefined || (result as { status: string }).status === "invalid").toBe(true);
    }
    expect((await service.addNote(ID, form({ text: "" }), "fr-CA")).status).toBe("invalid");
    expect((await service.setHold(ID, form({}), "fr-CA")).status).toBe("invalid");
    expect((await service.saveRetentionDays(form({ retentionDays: "x" }), "fr-CA")).status).toBe("invalid");
  });

  it("relays the applicant's documents, consents and withdrawal with the link token", async () => {
    const service = await import("@/features/applications/server/applications.service");
    vi.stubGlobal("fetch", answer(200, FILE));
    expect((await service.openApplication(ID, TOKEN, "fr-CA")).status).toBe("done");
    const file = new File([new Uint8Array([37, 80, 68, 70])], "bail.pdf", { type: "application/pdf" });
    const upload = new FormData();
    upload.append("proofKind", "RENT_PAYMENT");
    upload.append("file", file);
    expect((await service.addDocument(ID, upload, "fr-CA")).status).toBeDefined();
    expect((await service.addDocument(ID, new FormData(), "fr-CA")).status).toBe("invalid");
    expect((await service.removeDocument(ID, DOC, "fr-CA")).status).toBe("done");
    expect(await service.removeDocument(ID, "nope", "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect((await service.grantConsent(ID, "PROOF_REVIEW", DOC, "fr-CA")).status).toBe("done");
    expect(await service.grantConsent(ID, "PROOF_REVIEW", "nope", "fr-CA")).toEqual({
      status: "invalid",
      reason: "id",
    });
    expect((await service.withdrawConsent(ID, "PROOF_REVIEW", "fr-CA")).status).toBe("done");
    expect(await service.withdrawConsent(ID, "NOPE" as "PROOF_REVIEW", "fr-CA")).toEqual({
      status: "invalid",
      reason: "id",
    });
    expect((await service.withdrawApplication(ID, "fr-CA")).status).toBe("done");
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

describe("FR-TEN-05 BR-6, option A: 'Joindre mon historique Escalia'", () => {
  const TEXT = "0193f000-0000-7000-8000-000000000111";
  const SHARE = { period: "LAST_24", includeRent: false, sharedAt: "2027-01-12T15:00:00Z" };

  it("asks for a period, the text read and the box ticked; the rent only when chosen", () => {
    expect(parseAttach(form({ period: "LAST_12", consentTextId: TEXT, agree: "on" }))).toEqual({
      ok: true,
      body: { period: "LAST_12", includeRent: false, consentTextId: TEXT },
    });
    expect(parseAttach(form({ period: "ALL", consentTextId: TEXT, agree: "on", includeRent: "on" }))).toEqual({
      ok: true,
      body: { period: "ALL", includeRent: true, consentTextId: TEXT },
    });
    expect(parseAttach(form({ period: "LAST_6", consentTextId: TEXT, agree: "on" }))).toEqual({
      ok: false,
      reason: "id",
    });
    expect(parseAttach(form({ period: "LAST_12", consentTextId: TEXT }))).toEqual({ ok: false, reason: "consent" });
  });

  it("the text names the period; an attached history is the rent payment proof until withdrawn", () => {
    expect(withPeriod("Je partage {period} de mon historique.", "les 12 derniers mois")).toBe(
      "Je partage les 12 derniers mois de mon historique.",
    );
    const chosen = {
      draft: { ...empty, moveInDate: "2027-02-01", adultsCount: 1, proofKinds: ["RENT_PAYMENT" as const] },
      documents: [],
    };
    expect(missing(chosen)).toBe("documents");
    expect(missing({ ...chosen, rentalRecordShare: SHARE as never })).toBeUndefined();
    expect(missing({ ...chosen, rentalRecordShare: { ...SHARE, withdrawnAt: "2027-01-13T10:00:00Z" } as never })).toBe(
      "documents",
    );
    expect(shareActive(undefined)).toBe(false);
  });

  it("sends the link token with the signed-in session; refusals come back with their code", async () => {
    const { openApplication, attachRecord } = await import("@/features/applications/server/applications.service");
    vi.stubGlobal("fetch", answer(200, FILE));
    await openApplication(ID, TOKEN, "fr-CA");

    const attach = answer(200, { ...FILE, rentalRecordShare: SHARE });
    vi.stubGlobal("fetch", attach);
    const done = await attachRecord(ID, form({ period: "LAST_24", consentTextId: TEXT, agree: "on" }), "fr-CA");
    expect(done.status).toBe("done");
    expect(done.file?.rentalRecordShare?.period).toBe("LAST_24");
    expect(String(attach.mock.calls[0]?.[0])).toBe(`http://bff.test/actions/attach-rental-record/${ID}`);
    const init = attach.mock.calls[0]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>)["x-application-token"]).toBe(TOKEN);
    expect(String(init.headers && (init.headers as Record<string, string>).cookie)).toContain("ESCALIA_SESSION");
    expect(JSON.parse(String(init.body))).toEqual({ period: "LAST_24", includeRent: false, consentTextId: TEXT });

    vi.stubGlobal(
      "fetch",
      answer(422, {
        code: "screening.rental_record.email_mismatch",
        detail:
          "Le compte Escalia connecté n'a pas la même adresse courriel que cette candidature. Connectez-vous avec le compte de cette adresse.",
      }),
    );
    expect(
      await attachRecord(ID, form({ period: "LAST_24", consentTextId: TEXT, agree: "on" }), "fr-CA"),
    ).toMatchObject({ status: "refused", code: "screening.rental_record.email_mismatch" });
    expect(await attachRecord("nope", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
  });

  it("the landlord reads the shared copy, or only that it was withdrawn", () => {
    const detail = applicationDetailSchema.shape.rentalRecord;
    expect(
      detail.parse({
        state: "SHARED",
        period: "LAST_24",
        includeRent: false,
        generatedAt: "2027-01-12T15:00:00Z",
        tracked: 1,
        onTimeOrWithin5: 1,
        leases: [
          {
            city: "Montréal",
            postalPrefix: "H2S",
            startMonth: "2026-07",
            months: [{ month: "2027-01", status: "ON_TIME" }],
          },
        ],
      })?.leases[0]?.months[0]?.status,
    ).toBe("ON_TIME");
    expect(detail.parse({ state: "WITHDRAWN", withdrawnAt: "2027-01-13T10:00:00Z" })?.leases).toEqual([]);
  });
});

describe("FR-APP-03 BR-3: the applicant's file as the core sends it (screening.yaml)", () => {
  it("reads each consent text with its integer version", () => {
    const parsed = applicantFileSchema.safeParse({
      id: "01a25e93-6c58-7537-937b-88f3b3bfbca5",
      listingSlug: "h5n4cv528m",
      listingTitle: "4 ½ fictif",
      state: "DRAFT",
      emailVerified: true,
      applicant: {
        name: "Candidate Fictive",
        language: "fr",
        primary: true,
        email: "candidat@example.test",
        phone: null,
      },
      draft: {
        adultsCount: 2,
        coApplicants: [],
        language: "fr",
        proofKinds: ["RENT_PAYMENT"],
        pets: false,
        smoker: false,
      },
      documents: [],
      consents: [],
      consentTexts: [
        {
          id: "0193f000-0000-7000-8000-000000000103",
          purpose: "PROOF_REVIEW",
          version: 1,
          language: "fr",
          text: "Texte.",
        },
      ],
      waitlistRequested: false,
      retentionDays: 30,
    });
    expect(parsed.success).toBe(true);
  });
});
