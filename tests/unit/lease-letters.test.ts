import { beforeEach, describe, expect, it, vi } from "vitest";

import { letterListSchema, letterProblem, parseDraft } from "@/features/leases/schemas/lease-letters.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
let current: typeof store | { toString: () => string; get: () => undefined } = store;
vi.mock("next/headers", () => ({ cookies: async () => current }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
const env = { bffBaseUrl: "http://bff.test" as string | undefined };
vi.mock("@/server/config/env", () => ({ getServerEnv: () => env }));

const LEASE = "0197a000-0000-7000-8000-000000000001";
const TENANT = "0197a000-0000-7000-8000-000000000002";
const form = (values: Record<string, string>, recipients: string[] = [TENANT]) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  for (const one of recipients) data.append("recipient", one);
  return data;
};
const good = { subject: " Travaux ", body: " Bonjour " };
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("the letters of a lease (FR-DOC-03 BR-8)", () => {
  beforeEach(() => {
    current = store;
    env.bffBaseUrl = "http://bff.test";
  });

  it("reads the list of letters", () => {
    const letter = {
      id: "l1",
      leaseId: LEASE,
      subject: "Travaux",
      body: "Bonjour",
      recipientIds: [TENANT],
      documentId: "d1",
      sentAt: "2027-03-03T12:00:00Z",
    };
    expect(letterListSchema.parse({ letters: [letter] }).letters[0]?.subject).toBe("Travaux");
    expect(
      letterListSchema.parse({ letters: [], defaultMailingAddress: "1 rue A\nMontréal H2X 1A1" }).defaultMailingAddress,
    ).toContain("rue A");
    expect(letterListSchema.safeParse({ letters: [{ subject: "x" }] }).success).toBe(false);
  });

  it("reads the form and names what is wrong", () => {
    expect(parseDraft(form(good))).toEqual({
      ok: true,
      body: { subject: "Travaux", body: "Bonjour", recipientIds: [TENANT] },
    });
    expect(parseDraft(form({ ...good, subject: " " }))).toEqual({ ok: false, reason: "subject" });
    expect(parseDraft(form({ ...good, subject: "x".repeat(121) }))).toEqual({ ok: false, reason: "subject" });
    expect(parseDraft(form({ ...good, body: "" }))).toEqual({ ok: false, reason: "body" });
    expect(parseDraft(form({ ...good, body: "x".repeat(5001) }))).toEqual({ ok: false, reason: "body" });
    expect(parseDraft(form({ ...good, mailingAddress: " 12 rue des Lilas\nLaval " }))).toEqual({
      ok: true,
      body: { subject: "Travaux", body: "Bonjour", recipientIds: [TENANT], mailingAddress: "12 rue des Lilas\nLaval" },
    });
    expect(parseDraft(form({ ...good, mailingAddress: "x".repeat(301) }))).toEqual({ ok: false, reason: "address" });
    expect(parseDraft(form(good, []))).toEqual({ ok: false, reason: "recipients" });
    expect(parseDraft(form(good, ["pas-un-id"]))).toEqual({ ok: false, reason: "recipients" });
    const file = form(good, []);
    file.append("recipient", new Blob(["x"]));
    expect(parseDraft(file)).toEqual({ ok: false, reason: "recipients" });
    const missing = new FormData();
    expect(parseDraft(missing)).toEqual({ ok: false, reason: "subject" });
  });

  it("tells the problem of an outcome", () => {
    expect(letterProblem({ status: "done" })).toBeUndefined();
    expect(letterProblem({ status: "invalid", reason: "body" })).toBe("body");
    expect(letterProblem({ status: "refused", message: undefined })).toBe("refused");
  });

  it("reads the letters, or null when the core cannot", async () => {
    const { fetchLeaseLetters } = await import("@/features/leases/server/lease-letters.service");
    const ok = answer(200, { letters: [] });
    vi.stubGlobal("fetch", ok);
    expect(await fetchLeaseLetters(LEASE, "fr-CA")).toEqual({ letters: [] });
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await fetchLeaseLetters(LEASE, "fr-CA")).toBeNull();
  });

  it("sends a letter, with the CSRF token, and reports a refusal", async () => {
    const { sendLetter } = await import("@/features/leases/server/lease-letters.service");
    const fetcher = answer(201, {});
    vi.stubGlobal("fetch", fetcher);
    expect(await sendLetter(LEASE, form(good), "fr-CA")).toEqual({ status: "done" });
    const [url, init] = fetcher.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.pathname).toBe(`/actions/send-letter/${LEASE}`);
    expect((init.headers as Record<string, string>)["x-xsrf-token"]).toBe("tok");
    vi.stubGlobal("fetch", answer(422, { code: "lease.letter.title", detail: "Titre réservé" }));
    expect(await sendLetter(LEASE, form(good), "fr-CA")).toEqual({ status: "refused", message: "Titre réservé" });
    expect(await sendLetter("nope", form(good), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await sendLetter(LEASE, form({ ...good, body: "" }), "fr-CA")).toEqual({
      status: "invalid",
      reason: "body",
    });
  });

  it("FR-TEN-03 AC-2: warns when the jurisdiction check finds compulsory post-dated cheque wording", async () => {
    const { checkPostdatedChequeText } = await import("@/features/leases/server/lease-letters.service");
    const fetcher = answer(200, {
      allowed: true,
      findings: [{ outcome: "WARN", ruleKey: "lease.postdated_cheques.required_allowed" }],
    });
    vi.stubGlobal("fetch", fetcher);

    expect(await checkPostdatedChequeText("Des chèques postdatés obligatoires.", "fr-CA")).toBe(true);
    const [url, init] = fetcher.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.pathname).toBe("/actions/check-postdated-cheque-text");
    expect(init.body).toBe(JSON.stringify({ text: "Des chèques postdatés obligatoires." }));

    vi.stubGlobal("fetch", answer(200, { allowed: true, findings: [] }));
    expect(await checkPostdatedChequeText("Les chèques sont acceptés volontairement.", "fr-CA")).toBe(false);
    expect(await checkPostdatedChequeText("   ", "fr-CA")).toBe(false);
  });

  it("refreshes the lease page only after a letter was sent", async () => {
    const { sendLetterAction } = await import("@/features/leases/server/lease-letters.actions");
    vi.stubGlobal("fetch", answer(201, {}));
    await sendLetterAction(LEASE, form(good));
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/leases/[leaseId]", "page");
    revalidatePath.mockClear();
    await sendLetterAction(LEASE, form({ ...good, body: "" }));
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("previews a draft as a PDF that is never cached", async () => {
    const { previewLetter } = await import("@/features/leases/server/lease-letters.service");
    const pdf = vi.fn(async () => new Response("%PDF-1.4", { status: 200 }));
    const response = await previewLetter(LEASE, form(good), pdf as unknown as typeof fetch);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toBe("no-store");
    const [, init] = pdf.mock.calls[0] as unknown as [URL, RequestInit];
    expect((init.headers as Record<string, string>)["x-xsrf-token"]).toBe("tok");
  });

  it("previews without a CSRF cookie, and maps the failures", async () => {
    const { previewLetter } = await import("@/features/leases/server/lease-letters.service");
    current = { toString: () => "ESCALIA_SESSION=abc", get: () => undefined };
    const upstream = (status: number) => vi.fn(async () => new Response(null, { status })) as unknown as typeof fetch;
    const ok = vi.fn(async () => new Response("%PDF-1.4", { status: 200 }));
    await previewLetter(LEASE, form(good), ok as unknown as typeof fetch);
    const [, init] = ok.mock.calls[0] as unknown as [URL, RequestInit];
    expect((init.headers as Record<string, string>)["x-xsrf-token"]).toBeUndefined();
    expect((await previewLetter(LEASE, form(good), upstream(404))).status).toBe(404);
    expect((await previewLetter(LEASE, form(good), upstream(422))).status).toBe(422);
    expect((await previewLetter(LEASE, form(good), upstream(500))).status).toBe(502);
    expect((await previewLetter(LEASE, form({ ...good, body: "" }), upstream(200))).status).toBe(400);
    expect((await previewLetter(null, form(good), upstream(200))).status).toBe(404);
    expect((await previewLetter("nope", form(good), upstream(200))).status).toBe(404);
    env.bffBaseUrl = undefined;
    expect((await previewLetter(LEASE, form(good), upstream(200))).status).toBe(404);
  });
});

describe("the preview route of a letter", () => {
  it("hands the lease and the form to the preview", async () => {
    env.bffBaseUrl = "http://bff.test";
    const { POST } = await import("@/app/api/bff/leases/letters/preview/route");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("%PDF-1.4", { status: 200 })),
    );
    const request = new Request(`http://app.test/api/bff/leases/letters/preview?leaseId=${LEASE}`, {
      method: "POST",
      body: form(good),
    });
    expect((await POST(request)).status).toBe(200);
  });
});
