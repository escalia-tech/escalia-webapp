import { jsx } from "react/jsx-runtime";

import { IntlProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RenewalNoticePanel } from "@/features/leases/components/renewal-notice-panel";
import { TenantRenewalNotice } from "@/features/leases/components/tenant-renewal-notice";
import {
  awaitingAnswer,
  awaitingReceipt,
  canPrepare,
  canWithdraw,
  currentNotice,
  increasePercent,
  type ModificationNotice,
  parsePreparation,
  parseProof,
  renewable,
  type TenantNotice,
} from "@/features/leases/schemas/renewal-notices.schema";

import commonEn from "../../messages/en-CA/common.json";
import leasesEn from "../../messages/en-CA/leases.json";
import rightsEn from "../../messages/en-CA/rights.json";
import commonFr from "../../messages/fr-CA/common.json";
import leasesFr from "../../messages/fr-CA/leases.json";
import rightsFr from "../../messages/fr-CA/rights.json";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
vi.mock("@/server/config/env", () => ({ getServerEnv: () => ({ bffBaseUrl: "http://bff.test" }) }));
vi.mock("@/i18n/navigation", () => ({ Link: "a", useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/features/portfolio/server/documents.actions", () => ({ downloadAction: vi.fn() }));

const LEASE = "0197a000-0000-7000-8000-000000000002";
const NOTICE = "0197a000-0000-7000-8000-000000000401";
const TENANT = "0197a000-0000-7000-8000-000000000601";
const OTHER = "0197a000-0000-7000-8000-000000000602";
const REQUEST = "0197a000-0000-7000-8000-000000000701";

const notice: ModificationNotice = {
  id: NOTICE,
  number: "AV-2027-0001",
  leaseId: LEASE,
  state: "DRAFT",
  targetSendDate: "2027-01-15",
  renewalEffectiveDate: "2027-07-01",
  currentRentCents: 100_000,
  newRentCents: 103_100,
  increaseCents: 3_100,
  rentSource: "OVERRIDE",
  windowStatus: "VALID",
  documentId: "0197a000-0000-7000-8000-000000000501",
  recipients: [
    { personId: TENANT, legalName: "Camille Tremblay" },
    { personId: OTHER, legalName: "Alex Roy" },
  ],
  packVersion: "qc-2026.1",
};
const sent: ModificationNotice = {
  ...notice,
  state: "SENT",
  sentAt: "2027-01-15T15:00:00Z",
  recipients: [
    {
      personId: TENANT,
      legalName: "Camille Tremblay",
      deliveryMethod: "ESCALIA",
      receivedOn: "2027-01-16",
      replyDeadline: "2027-02-16",
    },
    { personId: OTHER, legalName: "Alex Roy" },
  ],
};
const tenantNotice: TenantNotice = {
  id: NOTICE,
  number: "AV-2027-0001",
  leaseId: LEASE,
  landlordName: "Gestion Exemple",
  unitAddress: "1 rue Test, 101, Montréal H1A 1A1",
  renewalEffectiveDate: "2027-07-01",
  currentRentCents: 100_000,
  newRentCents: 103_100,
  increaseCents: 3_100,
  increasePercentage: "3.10",
  documentId: "0197a000-0000-7000-8000-000000000501",
  receiptConfirmed: true,
  receivedOn: "2027-01-16",
  replyDeadline: "2027-02-16",
};

const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const urlOf = (fetcher: ReturnType<typeof answer>, call = 0) => (fetcher.mock.calls[call] as unknown as [URL])[0];
const bodyOf = (fetcher: ReturnType<typeof answer>, call = 0) =>
  JSON.parse(String((fetcher.mock.calls[call] as unknown as [URL, RequestInit])[1].body));

function form(values: Record<string, string | File>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}
const PROOF = () => new File([new Uint8Array([1, 2])], "preuve.pdf", { type: "application/pdf" });

describe("FR-REN-04: notice rules shown on the lease", () => {
  it("offers a notice only on a lease in force", () => {
    expect(["SIGNED", "ACTIVE", "RECORDED"].every(renewable)).toBe(true);
    expect(renewable("DRAFT")).toBe(false);
    expect(renewable("ENDED")).toBe(false);
  });

  it("works on the newest notice not withdrawn, and allows a new one once the last is settled or withdrawn", () => {
    const withdrawn = { ...notice, state: "WITHDRAWN" as const };
    expect(currentNotice([withdrawn, notice])).toBe(notice);
    expect(currentNotice([withdrawn])).toBeUndefined();
    expect(canPrepare([])).toBe(true);
    expect(canPrepare([withdrawn])).toBe(true);
    expect(canPrepare([{ ...sent, outcome: "ACCEPTED" }])).toBe(true);
    expect(canPrepare([sent])).toBe(false);
  });

  it("withdraws only before any answer and before the outcome (BR-9)", () => {
    expect(canWithdraw(notice)).toBe(true);
    expect(canWithdraw(sent)).toBe(true);
    expect(canWithdraw({ ...sent, outcome: "DEEMED_ACCEPTED" })).toBe(false);
    expect(canWithdraw({ ...sent, state: "ANSWERED" })).toBe(false);
    expect(canWithdraw({ ...notice, state: "WITHDRAWN" })).toBe(false);
    const answered = {
      ...sent,
      recipients: [{ personId: TENANT, legalName: "Camille Tremblay", answer: "ACCEPT" as const }],
    };
    expect(canWithdraw(answered)).toBe(false);
  });

  it("asks for a proof of receipt or a paper answer only for the tenants who need one", () => {
    expect(awaitingReceipt(notice)).toEqual([]);
    expect(awaitingReceipt(sent).map((one) => one.personId)).toEqual([OTHER]);
    expect(awaitingReceipt({ ...sent, outcome: "REFUSED" })).toEqual([]);
    expect(awaitingAnswer(notice)).toEqual([]);
    expect(awaitingAnswer(sent).map((one) => one.personId)).toEqual([TENANT]);
    expect(awaitingAnswer({ ...sent, outcome: "REFUSED" })).toEqual([]);
  });

  it("shows the increase as a percentage of the current rent", () => {
    expect(increasePercent(3_100, 100_000)).toBe("3.10");
    expect(increasePercent(100, 0)).toBeUndefined();
  });
});

describe("FR-REN-04: landlord forms", () => {
  const filled = {
    targetSendDate: "2027-01-15",
    newRent: "1031,00",
    acknowledgeDisclaimer: "on",
  };

  it("builds one item for the lease, with the acknowledgements as ticked", () => {
    expect(parsePreparation(LEASE, form(filled))).toEqual({
      ok: true,
      body: {
        targetSendDate: "2027-01-15",
        acknowledgeDisclaimer: true,
        items: [{ leaseId: LEASE, newRentCents: 103_100, acknowledgeLate: false, acknowledgeAboveCalculation: false }],
      },
    });
    const ticked = parsePreparation(
      LEASE,
      form({ ...filled, servicesPart: "0", acknowledgeLate: "on", acknowledgeAboveCalculation: "on" }),
    );
    expect(ticked).toMatchObject({
      ok: true,
      body: { items: [{ servicesPartIncreaseCents: 0, acknowledgeLate: true, acknowledgeAboveCalculation: true }] },
    });
  });

  it("names the first field to fix", () => {
    expect(parsePreparation(LEASE, form({ ...filled, targetSendDate: "15/01/2027" }))).toEqual({
      ok: false,
      field: "targetSendDate",
    });
    expect(parsePreparation(LEASE, form({ ...filled, newRent: "abc" }))).toEqual({ ok: false, field: "newRent" });
    expect(parsePreparation(LEASE, form({ ...filled, servicesPart: "x" }))).toEqual({
      ok: false,
      field: "servicesPart",
    });
    const { acknowledgeDisclaimer: _, ...unread } = filled;
    expect(parsePreparation(LEASE, form(unread))).toEqual({ ok: false, field: "acknowledgeDisclaimer" });
  });

  it("checks a proof of receipt and a paper answer", () => {
    const delivery = { recipientId: OTHER, method: "BAILIFF", reference: "H-1", date: "2027-01-20", file: PROOF() };
    expect(parseProof(form(delivery), "delivery")).toMatchObject({
      ok: true,
      fields: { recipientId: OTHER, choice: "BAILIFF", reference: "H-1", date: "2027-01-20" },
    });
    const paper = { recipientId: TENANT, answer: "REFUSE", date: "2027-01-22", file: PROOF() };
    expect(parseProof(form(paper), "answer")).toMatchObject({ ok: true, fields: { choice: "REFUSE" } });
    expect(parseProof(form({ ...delivery, recipientId: "" }), "delivery")).toEqual({ ok: false, field: "recipientId" });
    expect(parseProof(form({ ...delivery, method: "PIGEON" }), "delivery")).toEqual({ ok: false, field: "method" });
    expect(parseProof(form({ ...paper, answer: "MAYBE" }), "answer")).toEqual({ ok: false, field: "answer" });
    expect(parseProof(form({ ...delivery, reference: "" }), "delivery")).toEqual({ ok: false, field: "reference" });
    expect(parseProof(form({ ...delivery, reference: "x".repeat(121) }), "delivery")).toEqual({
      ok: false,
      field: "reference",
    });
    expect(parseProof(form({ ...delivery, date: "" }), "delivery")).toEqual({ ok: false, field: "date" });
    expect(parseProof(form({ ...delivery, file: "" }), "delivery")).toEqual({ ok: false, field: "file" });
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.pdf");
    expect(parseProof(form({ ...delivery, file: big }), "delivery")).toEqual({ ok: false, field: "file" });
    const empty = new File([], "vide.pdf");
    expect(parseProof(form({ ...delivery, file: empty }), "delivery")).toEqual({ ok: false, field: "file" });
    const longName = new File([new Uint8Array([1])], `${"a".repeat(252)}.pdf`);
    expect(parseProof(form({ ...delivery, file: longName }), "delivery")).toEqual({ ok: false, field: "file" });
    const noName = new File([new Uint8Array([1])], "");
    expect(parseProof(form({ ...delivery, file: noName }), "delivery")).toEqual({ ok: false, field: "file" });
  });
});

describe("FR-REN-04: BFF calls", () => {
  beforeEach(() => revalidatePath.mockClear());
  afterEach(() => vi.unstubAllGlobals());

  it("reads the lease's notices and the tenant's notice", async () => {
    const { fetchLeaseNotices, fetchTenantNotice } = await import("@/features/leases/server/renewal-notices.service");
    const list = answer(200, { items: [notice] });
    vi.stubGlobal("fetch", list);
    expect(await fetchLeaseNotices(LEASE, "fr-CA")).toEqual([notice]);
    expect(urlOf(list).pathname).toBe("/pages/renewal-notices");
    expect(urlOf(list).searchParams.get("leaseId")).toBe(LEASE);
    const one = answer(200, tenantNotice);
    vi.stubGlobal("fetch", one);
    expect(await fetchTenantNotice(LEASE, NOTICE, false, "fr-CA")).toEqual(tenantNotice);
    expect(urlOf(one).pathname).toBe(`/pages/my-renewal-notice/${LEASE}/${NOTICE}`);
    expect(urlOf(one).searchParams.get("confirmReceipt")).toBe("false");
  });

  it('FR-TEN-01 AC-5: reads the tenant\'s notices to answer for "À faire"', async () => {
    const { fetchTenantNoticesToAnswer } = await import("@/features/leases/server/renewal-notices.service");
    const list = answer(200, { items: [tenantNotice] });
    vi.stubGlobal("fetch", list);
    expect(await fetchTenantNoticesToAnswer(LEASE, "fr-CA")).toEqual([tenantNotice]);
    expect(urlOf(list).pathname).toBe(`/pages/my-renewal-notices/${LEASE}`);
  });

  it("prepares, signs, sends and withdraws, refreshing the lease page", async () => {
    const actions = await import("@/features/leases/server/renewal-notices.actions");
    const prepared = answer(201, { items: [notice] });
    vi.stubGlobal("fetch", prepared);
    const preparation = form({ targetSendDate: "2027-01-15", newRent: "1031", acknowledgeDisclaimer: "on" });
    expect(await actions.prepareNoticeAction(LEASE, preparation)).toEqual({ status: "done", notice });
    expect(urlOf(prepared).pathname).toBe("/actions/prepare-renewal-notices");
    expect(bodyOf(prepared).items[0].leaseId).toBe(LEASE);
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/leases/[leaseId]", "page");

    const signing = answer(200, { items: [{ ...notice, state: "SIGNING", signingRequestId: REQUEST }] });
    vi.stubGlobal("fetch", signing);
    expect(await actions.signNoticeAction(NOTICE)).toMatchObject({ status: "done", signHere: `/sign/${REQUEST}` });
    expect(bodyOf(signing)).toEqual({ noticeIds: [NOTICE] });
    vi.stubGlobal("fetch", answer(200, { items: [notice] }));
    expect(await actions.signNoticeAction(NOTICE)).toEqual({ status: "done", notice });

    const sending = answer(200, sent);
    vi.stubGlobal("fetch", sending);
    expect(await actions.sendNoticeAction(NOTICE)).toEqual({ status: "done", notice: sent });
    expect(urlOf(sending).pathname).toBe(`/actions/send-renewal-notice/${NOTICE}`);
    const withdrawing = answer(200, { ...sent, state: "WITHDRAWN" });
    vi.stubGlobal("fetch", withdrawing);
    expect(await actions.withdrawNoticeAction(NOTICE)).toMatchObject({ status: "done" });
    expect(urlOf(withdrawing).pathname).toBe(`/actions/withdraw-renewal-notice/${NOTICE}`);
  });

  it("uploads a proof of receipt and a paper answer as base64", async () => {
    const actions = await import("@/features/leases/server/renewal-notices.actions");
    const delivered = answer(200, sent);
    vi.stubGlobal("fetch", delivered);
    const proof = form({ recipientId: OTHER, method: "BAILIFF", reference: "H-1", date: "2027-01-20", file: PROOF() });
    expect(await actions.recordDeliveryAction(NOTICE, proof)).toMatchObject({ status: "done" });
    expect(bodyOf(delivered)).toEqual({
      recipientId: OTHER,
      method: "BAILIFF",
      reference: "H-1",
      receivedOn: "2027-01-20",
      fileName: "preuve.pdf",
      contentBase64: "AQI=",
    });
    const paper = answer(200, sent);
    vi.stubGlobal("fetch", paper);
    const scan = form({ recipientId: TENANT, answer: "REFUSE", date: "2027-01-22", file: PROOF() });
    expect(await actions.recordPaperAnswerAction(NOTICE, scan)).toMatchObject({ status: "done" });
    expect(urlOf(paper).pathname).toBe(`/actions/record-renewal-notice-paper-answer/${NOTICE}`);
    expect(bodyOf(paper)).toMatchObject({ recipientId: TENANT, answer: "REFUSE", answeredOn: "2027-01-22" });
  });

  it("returns the core's refusal, or a generic one, and refreshes nothing", async () => {
    const actions = await import("@/features/leases/server/renewal-notices.actions");
    const detail = "Cette date d'envoi est avant le début du délai pour donner l'avis.";
    vi.stubGlobal("fetch", answer(422, { code: "renewals.notice.too_early", detail }));
    const preparation = form({ targetSendDate: "2026-12-01", newRent: "1031", acknowledgeDisclaimer: "on" });
    expect(await actions.prepareNoticeAction(LEASE, preparation)).toEqual({ status: "refused", message: detail });
    expect(await actions.signNoticeAction(NOTICE)).toEqual({ status: "refused", message: detail });
    vi.stubGlobal("fetch", answer(200, { unexpected: true }));
    expect(await actions.sendNoticeAction(NOTICE)).toEqual({ status: "refused", message: undefined });
    expect(await actions.prepareNoticeAction(LEASE, preparation)).toEqual({ status: "refused", message: undefined });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("refuses a bad id or form without calling the BFF", async () => {
    const actions = await import("@/features/leases/server/renewal-notices.actions");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const empty = form({});
    expect(await actions.prepareNoticeAction("nope", empty)).toEqual({ status: "invalid", field: "leaseId" });
    expect(await actions.prepareNoticeAction(LEASE, empty)).toEqual({ status: "invalid", field: "targetSendDate" });
    for (const action of [actions.signNoticeAction, actions.sendNoticeAction, actions.withdrawNoticeAction]) {
      expect(await action("nope")).toEqual({ status: "invalid", field: "noticeId" });
    }
    expect(await actions.recordDeliveryAction("nope", empty)).toEqual({ status: "invalid", field: "noticeId" });
    expect(await actions.recordDeliveryAction(NOTICE, empty)).toEqual({ status: "invalid", field: "recipientId" });
    expect(await actions.recordPaperAnswerAction("nope", empty)).toEqual({ status: "invalid", field: "noticeId" });
    expect(await actions.recordPaperAnswerAction(NOTICE, empty)).toEqual({ status: "invalid", field: "recipientId" });
    expect(await actions.answerNoticeAction(LEASE, NOTICE, "MAYBE")).toEqual({ status: "refused", message: undefined });
    expect(await actions.answerNoticeAction("nope", NOTICE, "ACCEPT")).toMatchObject({ status: "refused" });
    expect(await actions.answerNoticeAction(LEASE, "nope", "ACCEPT")).toMatchObject({ status: "refused" });
    expect(await actions.confirmNoticeReceiptAction("nope", NOTICE)).toBe(false);
    expect(await actions.confirmNoticeReceiptAction(LEASE, "nope")).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("confirms the tenant's receipt and sends the answer to signature", async () => {
    const actions = await import("@/features/leases/server/renewal-notices.actions");
    const confirm = answer(200, tenantNotice);
    vi.stubGlobal("fetch", confirm);
    expect(await actions.confirmNoticeReceiptAction(LEASE, NOTICE)).toBe(true);
    expect(urlOf(confirm).searchParams.get("confirmReceipt")).toBe("true");
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/tenant/[leaseId]/notices/[noticeId]", "page");
    revalidatePath.mockClear();
    vi.stubGlobal("fetch", answer(200, { ...tenantNotice, receiptConfirmed: false }));
    expect(await actions.confirmNoticeReceiptAction(LEASE, NOTICE)).toBe(false);
    vi.stubGlobal("fetch", answer(404, { code: "renewals.notice.not_found" }));
    expect(await actions.confirmNoticeReceiptAction(LEASE, NOTICE)).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();

    const answered = answer(200, { ...tenantNotice, pendingAnswer: "ACCEPT", answerSigningRequestId: REQUEST });
    vi.stubGlobal("fetch", answered);
    expect(await actions.answerNoticeAction(LEASE, NOTICE, "ACCEPT")).toEqual({
      status: "done",
      signHere: `/sign/${REQUEST}`,
    });
    expect(urlOf(answered).pathname).toBe(`/actions/answer-renewal-notice/${LEASE}/${NOTICE}`);
    expect(bodyOf(answered)).toEqual({ answer: "ACCEPT" });
    vi.stubGlobal("fetch", answer(200, tenantNotice));
    expect(await actions.answerNoticeAction(LEASE, NOTICE, "LEAVE")).toEqual({ status: "done", signHere: undefined });
    vi.stubGlobal(
      "fetch",
      answer(422, { code: "renewals.notice.already_answered", detail: "Une réponse a déjà été donnée à cet avis." }),
    );
    expect(await actions.answerNoticeAction(LEASE, NOTICE, "REFUSE")).toEqual({
      status: "refused",
      message: "Une réponse a déjà été donnée à cet avis.",
    });
    vi.stubGlobal("fetch", answer(200, { unexpected: true }));
    expect(await actions.answerNoticeAction(LEASE, NOTICE, "REFUSE")).toEqual({
      status: "refused",
      message: undefined,
    });
  });
});

describe("FR-REN-04: screens", () => {
  const render = (locale: string, messages: Record<string, unknown>, element: ReturnType<typeof jsx>) =>
    renderToStaticMarkup(jsx(IntlProvider, { locale, timeZone: "UTC", messages, children: element }))
      .replaceAll("&#x27;", "'")
      .replaceAll("&amp;", "&");

  it.each([
    ["fr-CA", { common: commonFr, leases: leasesFr }],
    ["en-CA", { common: commonEn, leases: leasesEn }],
  ] as const)("shows the landlord the disclaimer, the notice and what comes next in %s", (locale, messages) => {
    const texts = messages.leases.renewalNotice;
    const empty = render(
      locale,
      messages,
      jsx(RenewalNoticePanel, { leaseId: LEASE, currentRentCents: 100_000, notices: [] }),
    );
    expect(empty).toContain('data-testid="legal-disclaimer"');
    expect(empty).toContain(texts.prepare);
    expect(empty).toContain(texts.acknowledgeDisclaimer);

    const draft = render(
      locale,
      messages,
      jsx(RenewalNoticePanel, { leaseId: LEASE, currentRentCents: 100_000, notices: [notice] }),
    );
    expect(draft).toContain("AV-2027-0001");
    expect(draft).toContain(texts.next.DRAFT);
    expect(draft).toContain(texts.sign);
    expect(draft).not.toContain(texts.prepare);
    expect(draft).toContain("3.10 %");

    const following = render(
      locale,
      messages,
      jsx(RenewalNoticePanel, {
        leaseId: LEASE,
        currentRentCents: 100_000,
        notices: [{ ...sent, windowStatus: "LATE_RENEWED_AS_IS", aboveCalculation: true, replyDeadline: "2027-02-16" }],
      }),
    );
    expect(following).toContain(texts.delivery.title);
    expect(following).toContain(texts.paper.title);
    expect(following).toContain(texts.late);
    expect(following).toContain(texts.above);
    expect(following).toContain(texts.notReceived);
    expect(following).toContain(texts.withdraw);

    const refused = render(
      locale,
      messages,
      jsx(RenewalNoticePanel, {
        leaseId: LEASE,
        currentRentCents: 100_000,
        notices: [
          {
            ...sent,
            state: "ANSWERED",
            outcome: "REFUSED",
            talApplicationDeadline: "2027-02-22",
            recipients: [
              {
                personId: TENANT,
                legalName: "Camille Tremblay",
                deliveryMethod: "BAILIFF",
                receivedOn: "2027-01-16",
                answer: "REFUSE",
                answeredOn: "2027-01-22",
                answerDocumentId: REQUEST,
              },
            ],
          },
        ],
      }),
    );
    expect(refused).toContain(texts.outcome.REFUSED);
    expect(refused).toContain(texts.talDeadline);
    expect(refused).toContain(texts.downloadAnswer);
    expect(refused).toContain(texts.prepare);
    expect(refused).not.toContain(texts.withdraw);

    const signing = render(
      locale,
      messages,
      jsx(RenewalNoticePanel, {
        leaseId: LEASE,
        currentRentCents: 100_000,
        notices: [{ ...notice, state: "SIGNING", signingRequestId: REQUEST }],
      }),
    );
    expect(signing).toContain(`/sign/${REQUEST}`);
    const signed = render(
      locale,
      messages,
      jsx(RenewalNoticePanel, { leaseId: LEASE, currentRentCents: 100_000, notices: [{ ...notice, state: "SIGNED" }] }),
    );
    expect(signed).toContain(texts.send);
  });

  it.each([
    ["fr-CA", { common: commonFr, leases: leasesFr, rights: rightsFr }],
    ["en-CA", { common: commonEn, leases: leasesEn, rights: rightsEn }],
  ] as const)("lets the tenant open, read and answer the notice in %s", (locale, messages) => {
    const texts = messages.leases.tenantRenewalNotice;
    const closed = render(
      locale,
      messages,
      jsx(TenantRenewalNotice, { notice: { ...tenantNotice, receiptConfirmed: false } }),
    );
    expect(closed).toContain(texts.open);
    expect(closed).toContain(texts.openHint);
    expect(closed).not.toContain("<legend");

    const open = render(
      locale,
      messages,
      jsx(TenantRenewalNotice, { notice: { ...tenantNotice, servicesPartIncreaseCents: 500 } }),
    );
    expect(open).toContain(texts.answerTitle);
    expect(open).toContain(texts.answer.REFUSE);
    expect(open).toContain(texts.silence);
    expect(open).toContain(texts.servicesPart);
    expect(open).toContain("/droits/tenant-rent-increase");

    const pending = render(
      locale,
      messages,
      jsx(TenantRenewalNotice, {
        notice: { ...tenantNotice, pendingAnswer: "ACCEPT", answerSigningRequestId: REQUEST },
      }),
    );
    expect(pending).toContain(`/sign/${REQUEST}`);
    expect(pending).not.toContain("<legend");

    const done = render(
      locale,
      messages,
      jsx(TenantRenewalNotice, { notice: { ...tenantNotice, answer: "LEAVE", answeredOn: "2027-01-20" } }),
    );
    expect(done).toContain(texts.answer.LEAVE);
    const withdrawn = render(
      locale,
      messages,
      jsx(TenantRenewalNotice, { notice: { ...tenantNotice, withdrawn: true } }),
    );
    expect(withdrawn).toContain(texts.withdrawn);
    expect(withdrawn).not.toContain("<legend");
  });
});
