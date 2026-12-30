import { jsx } from "react/jsx-runtime";

import { IntlProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RenewalNoticeBatch } from "@/features/leases/components/renewal-notice-batch";
import { RenewalNoticePanel } from "@/features/leases/components/renewal-notice-panel";
import {
  calculationChoices,
  inBatches,
  type ModificationNotice,
  parseBatchPreparation,
  parsePreparation,
} from "@/features/leases/schemas/renewal-notices.schema";

import commonEn from "../../messages/en-CA/common.json";
import leasesEn from "../../messages/en-CA/leases.json";
import signingEn from "../../messages/en-CA/signing.json";
import commonFr from "../../messages/fr-CA/common.json";
import leasesFr from "../../messages/fr-CA/leases.json";
import signingFr from "../../messages/fr-CA/signing.json";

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

const CALCULATION = "0197a000-0000-7000-8000-000000000301";
const BUILDING = "0197a000-0000-7000-8000-000000000001";
const UNIT = "0197a000-0000-7000-8000-000000000101";
const LEASE = "0197a000-0000-7000-8000-000000000002";
const SECOND_LEASE = "0197a000-0000-7000-8000-000000000003";
const NOTICE = "0197a000-0000-7000-8000-000000000401";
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
  rentSource: "CALCULATION",
  windowStatus: "VALID",
  documentId: "0197a000-0000-7000-8000-000000000501",
  recipients: [{ personId: "0197a000-0000-7000-8000-000000000601", legalName: "Camille Tremblay" }],
  packVersion: "qc-2026.1",
};

const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const urlOf = (fetcher: ReturnType<typeof answer>, call = 0) => (fetcher.mock.calls[call] as unknown as [URL])[0];
const bodyOf = (fetcher: ReturnType<typeof answer>, call = 0) =>
  JSON.parse(String((fetcher.mock.calls[call] as unknown as [URL, RequestInit])[1].body));
/** Answers each call in turn with the next status and body. */
const answers = (...replies: [number, unknown][]) => {
  let next = 0;
  return vi.fn(async () => {
    const [status, body] = replies[Math.min(next++, replies.length - 1)] as [number, unknown];
    return new Response(JSON.stringify(body), { status });
  });
};

function form(values: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    for (const one of Array.isArray(value) ? value : [value]) data.append(name, one);
  }
  return data;
}

const batch = {
  targetSendDate: "2027-01-15",
  lease: [LEASE, SECOND_LEASE],
  [`newRent.${LEASE}`]: "1031",
  [`newRent.${SECOND_LEASE}`]: "1200,50",
  acknowledgeDisclaimer: "on",
};
const signature = { typedName: "Gestion Exemple", consent: "on" };

describe("FR-REN-04 BR-4: the building's batch, read from the form", () => {
  it("makes one item per ticked lease, each naming the saved calculation", () => {
    expect(parseBatchPreparation(CALCULATION, form({ ...batch, acknowledgeLate: "on" }))).toEqual({
      ok: true,
      body: {
        targetSendDate: "2027-01-15",
        acknowledgeDisclaimer: true,
        items: [
          {
            leaseId: LEASE,
            newRentCents: 103_100,
            calculationId: CALCULATION,
            acknowledgeLate: true,
            acknowledgeAboveCalculation: false,
          },
          {
            leaseId: SECOND_LEASE,
            newRentCents: 120_050,
            calculationId: CALCULATION,
            acknowledgeLate: true,
            acknowledgeAboveCalculation: false,
          },
        ],
      },
    });
  });

  it("names the first field to fix", () => {
    expect(parseBatchPreparation("nope", form(batch))).toEqual({ ok: false, field: "calculationId" });
    expect(parseBatchPreparation(CALCULATION, form({ ...batch, targetSendDate: "" }))).toEqual({
      ok: false,
      field: "targetSendDate",
    });
    expect(parseBatchPreparation(CALCULATION, form({ ...batch, lease: [] }))).toEqual({ ok: false, field: "leases" });
    expect(parseBatchPreparation(CALCULATION, form({ ...batch, lease: ["nope"] }))).toEqual({
      ok: false,
      field: "leases",
    });
    expect(parseBatchPreparation(CALCULATION, form({ ...batch, [`newRent.${LEASE}`]: "x" }))).toEqual({
      ok: false,
      field: "newRent",
    });
    const { acknowledgeDisclaimer: _, ...unread } = batch;
    expect(parseBatchPreparation(CALCULATION, form(unread))).toEqual({ ok: false, field: "acknowledgeDisclaimer" });
  });

  it("lets the lease's form name a saved calculation", () => {
    const filled = { targetSendDate: "2027-01-15", newRent: "1031", acknowledgeDisclaimer: "on" };
    expect(parsePreparation(LEASE, form({ ...filled, calculationId: CALCULATION }))).toMatchObject({
      ok: true,
      body: { items: [{ calculationId: CALCULATION }] },
    });
    expect(parsePreparation(LEASE, form({ ...filled, calculationId: "nope" }))).toEqual({
      ok: false,
      field: "calculationId",
    });
    const none = parsePreparation(LEASE, form({ ...filled, calculationId: "" }));
    expect(none.ok && "calculationId" in (none.body.items[0] ?? {})).toBe(false);
  });

  it("offers the saved calculations that propose a rent for the unit, and splits signatures by twenty", () => {
    const saved = (id: string, units: { unitId: string; proposal?: { newRentCents: number } | null }[]) => ({
      id,
      createdAt: "2027-01-10T15:00:00Z",
      result: { cycle: "2027-2028", units },
    });
    expect(
      calculationChoices(
        [
          saved(CALCULATION, [{ unitId: UNIT, proposal: { newRentCents: 103_100 } }]),
          saved("other", [{ unitId: UNIT, proposal: null }]),
          saved("elsewhere", [{ unitId: "another", proposal: { newRentCents: 1 } }]),
        ],
        UNIT,
      ),
    ).toEqual([{ id: CALCULATION, cycle: "2027-2028", createdAt: "2027-01-10T15:00:00Z", newRentCents: 103_100 }]);
    const ids = Array.from({ length: 45 }, (_, index) => index);
    expect(inBatches(ids).map((one) => one.length)).toEqual([20, 20, 5]);
    expect(inBatches([])).toEqual([]);
  });
});

describe("FR-REN-04 BR-4: the building's batch through the BFF", () => {
  beforeEach(() => revalidatePath.mockClear());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("prepares the drafts of one building and refreshes the building and lease pages", async () => {
    const actions = await import("@/features/leases/server/renewal-notices.actions");
    const prepared = answer(201, { items: [notice] });
    vi.stubGlobal("fetch", prepared);
    expect(await actions.prepareNoticesAction(CALCULATION, form(batch))).toEqual({
      status: "done",
      notices: [notice],
    });
    expect(urlOf(prepared).pathname).toBe("/actions/prepare-renewal-notices");
    expect(bodyOf(prepared).items).toHaveLength(2);
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/buildings/[id]", "page");

    const detail = "Préparez les avis d'un seul immeuble à la fois.";
    vi.stubGlobal("fetch", answer(422, { code: "renewals.notice.mixed_buildings", detail }));
    expect(await actions.prepareNoticesAction(CALCULATION, form(batch))).toEqual({
      status: "refused",
      message: detail,
    });
    vi.stubGlobal("fetch", answer(200, { unexpected: true }));
    expect(await actions.prepareNoticesAction(CALCULATION, form(batch))).toEqual({
      status: "refused",
      message: undefined,
    });
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect(await actions.prepareNoticesAction(CALCULATION, form({}))).toEqual({
      status: "invalid",
      field: "targetSendDate",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("asks one signing request per notice, then signs them all with one name, twenty at a time", async () => {
    const actions = await import("@/features/leases/server/renewal-notices.actions");
    const many = Array.from({ length: 21 }, (_, index) => ({
      ...notice,
      id: `0197a000-0000-7000-8000-0000000004${String(index).padStart(2, "0")}`,
      state: "SIGNING" as const,
      signingRequestId: `0197a000-0000-7000-8000-0000000007${String(index).padStart(2, "0")}`,
    }));
    const calls = answers([200, { items: [...many, { ...notice, state: "SIGNING" }] }], [200, {}], [200, {}]);
    vi.stubGlobal("fetch", calls);
    const ids = many.map((one) => one.id);
    expect(await actions.signNoticesAtOnceAction(ids, form(signature))).toMatchObject({ status: "done" });
    expect(urlOf(calls).pathname).toBe("/actions/sign-renewal-notices");
    expect(bodyOf(calls)).toEqual({ noticeIds: ids });
    expect(urlOf(calls, 1).pathname).toBe("/actions/signing/sign-batch");
    expect(bodyOf(calls, 1)).toEqual({
      requestIds: many.slice(0, 20).map((one) => one.signingRequestId),
      typedName: "Gestion Exemple",
      confirmVariation: false,
    });
    expect(bodyOf(calls, 2).requestIds).toEqual([many[20]?.signingRequestId]);
  });

  it("says when the name differs from the account, and checks the signature before any call", async () => {
    const actions = await import("@/features/leases/server/renewal-notices.actions");
    const detail = "Ce nom diffère du vôtre. Confirmez cette variation pour signer.";
    vi.stubGlobal(
      "fetch",
      answers(
        [200, { items: [{ ...notice, state: "SIGNING", signingRequestId: REQUEST }] }],
        [422, { code: "signing.name_variation", detail }],
      ),
    );
    expect(await actions.signNoticesAtOnceAction([NOTICE], form(signature))).toEqual({
      status: "refused",
      message: detail,
      nameVariation: true,
    });
    vi.stubGlobal(
      "fetch",
      answers(
        [200, { items: [{ ...notice, state: "SIGNING", signingRequestId: REQUEST }] }],
        [422, { code: "signing.batch_not_allowed" }],
      ),
    );
    expect(await actions.signNoticesAtOnceAction([NOTICE], form(signature))).toMatchObject({
      status: "refused",
      nameVariation: false,
    });
    vi.stubGlobal("fetch", answer(422, { code: "renewals.notice.invalid_state", detail }));
    expect(await actions.signNoticesAtOnceAction([NOTICE], form(signature))).toEqual({
      status: "refused",
      message: "Cette action n'est pas possible à cette étape de l'avis.",
    });
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect(await actions.signNoticesAtOnceAction([], form(signature))).toEqual({
      status: "invalid",
      field: "noticeId",
    });
    expect(await actions.signNoticesAtOnceAction(["nope"], form(signature))).toEqual({
      status: "invalid",
      field: "noticeId",
    });
    expect(await actions.signNoticesAtOnceAction([NOTICE], form({ consent: "on" }))).toEqual({
      status: "invalid",
      field: "name",
    });
    expect(await actions.signNoticesAtOnceAction([NOTICE], form({ typedName: "Gestion Exemple" }))).toEqual({
      status: "invalid",
      field: "consent",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sends each notice, trying again a moment later when its signature is not recorded yet", async () => {
    vi.useFakeTimers();
    const actions = await import("@/features/leases/server/renewal-notices.actions");
    const sentNotice = { ...notice, state: "DELIVERED" as const, sentAt: "2027-01-15T15:00:00Z" };
    const calls = answers([422, { code: "renewals.notice.not_signed" }], [200, sentNotice]);
    vi.stubGlobal("fetch", calls);
    const sending = actions.sendNoticesAction([NOTICE]);
    await vi.runAllTimersAsync();
    expect(await sending).toEqual({ status: "done", notices: [sentNotice] });
    expect(calls).toHaveBeenCalledTimes(2);
    expect(urlOf(calls, 1).pathname).toBe(`/actions/send-renewal-notice/${NOTICE}`);

    const detail = "L'avis doit être signé avant d'être envoyé.";
    const stuck = answer(422, { code: "renewals.notice.not_signed", detail });
    vi.stubGlobal("fetch", stuck);
    const giving = actions.sendNoticesAction([NOTICE]);
    await vi.runAllTimersAsync();
    expect(await giving).toEqual({ status: "refused", message: detail });
    expect(stuck).toHaveBeenCalledTimes(3);
    vi.stubGlobal("fetch", answer(200, { unexpected: true }));
    expect(await actions.sendNoticesAction([NOTICE])).toEqual({ status: "refused", message: undefined });
    expect(await actions.sendNoticesAction(["nope"])).toEqual({ status: "invalid", field: "noticeId" });
  });

  it("finds the lease's building, then the saved calculations for its unit", async () => {
    const { fetchLeaseCalculations } = await import("@/features/leases/server/renewal-notices.service");
    const groups = {
      groups: [
        {
          buildingId: BUILDING,
          code: "B-1",
          displayName: "1 rue Test",
          leases: [{ id: LEASE, unitId: UNIT, unitLabel: "101", status: "ACTIVE", tenants: [] }],
        },
      ],
    };
    const saved = {
      id: CALCULATION,
      buildingId: BUILDING,
      createdAt: "2027-01-10T15:00:00Z",
      sharedWithTenant: false,
      result: {
        method: "TAL_2026",
        cycle: "2027-2028",
        packVersion: "2026.1",
        available: true,
        missingCurrent: [],
        indicative: true,
        units: [
          {
            unitId: UNIT,
            occupancy: "RENTED",
            share: "1",
            proposal: {
              lines: {},
              monthlyIncreaseCents: 3_100,
              newRentCents: 103_100,
              suggestedWholeDollarRent: 1031,
              servicesPartIncrease: "0",
              missingPriorYearBaseline: [],
              warnings: [],
            },
          },
        ],
      },
    };
    const calls = answers([200, groups], [200, { items: [saved] }]);
    vi.stubGlobal("fetch", calls);
    expect(await fetchLeaseCalculations(LEASE, UNIT, "fr-CA")).toEqual([
      { id: CALCULATION, cycle: "2027-2028", createdAt: "2027-01-10T15:00:00Z", newRentCents: 103_100 },
    ]);
    expect(urlOf(calls, 1).pathname).toBe("/pages/rent-calculations");
    expect(urlOf(calls, 1).searchParams.get("buildingId")).toBe(BUILDING);
    expect(urlOf(calls, 1).searchParams.get("unitId")).toBe(UNIT);
    const lonely = answer(200, groups);
    vi.stubGlobal("fetch", lonely);
    expect(await fetchLeaseCalculations(SECOND_LEASE, UNIT, "fr-CA")).toEqual([]);
    expect(lonely).toHaveBeenCalledTimes(1);
  });
});

describe("FR-REN-04 BR-4: the batch and the lease's form on screen", () => {
  const render = (locale: string, messages: Record<string, unknown>, element: ReturnType<typeof jsx>) =>
    renderToStaticMarkup(jsx(IntlProvider, { locale, timeZone: "UTC", messages, children: element }))
      .replaceAll("&#x27;", "'")
      .replaceAll("&amp;", "&");

  it.each([
    ["fr-CA", { common: commonFr, leases: leasesFr, signing: signingFr }],
    ["en-CA", { common: commonEn, leases: leasesEn, signing: signingEn }],
  ] as const)("lists the units to include with their proposed rent, in %s", (locale, messages) => {
    const texts = messages.leases.renewalBatch;
    const html = render(
      locale,
      messages,
      jsx(RenewalNoticeBatch, {
        calculationId: CALCULATION,
        sendDate: "2027-01-15",
        rows: [{ leaseId: LEASE, unitLabel: "101", currentRentCents: 100_000, proposedRentCents: 103_100 }],
      }),
    );
    expect(html).toContain(texts.title);
    expect(html).toContain(texts.step.sign);
    expect(html).toContain(`value="${LEASE}"`);
    expect(html).toContain('value="1031.00"');
    expect(html).toContain('value="2027-01-15"');
    expect(html).toContain(texts.useSuggestedDate);
    expect(html).toContain(texts.useToday);
    expect(html).toContain(`aria-label="${texts.calendar}"`);
    expect(html).toContain(texts.prepare);
    const none = render(
      locale,
      messages,
      jsx(RenewalNoticeBatch, { calculationId: CALCULATION, sendDate: "", rows: [] }),
    );
    expect(none).toContain(texts.none);
  });

  it.each([
    ["fr-CA", { common: commonFr, leases: leasesFr }],
    ["en-CA", { common: commonEn, leases: leasesEn }],
  ] as const)("lets the lease's form pick a saved calculation, prefilled, in %s", (locale, messages) => {
    const texts = messages.leases.renewalNotice.calculation;
    const html = render(
      locale,
      messages,
      jsx(RenewalNoticePanel, {
        leaseId: LEASE,
        currentRentCents: 100_000,
        notices: [],
        calculations: [
          { id: CALCULATION, cycle: "2027-2028", createdAt: "2027-01-10T15:00:00Z", newRentCents: 103_100 },
        ],
      }),
    );
    expect(html).toContain(texts.label);
    expect(html).toContain(texts.none);
    expect(html).toContain("2027-2028");
    expect(html).toContain('value="1031.00"');
    expect(html).toContain('name="targetSendDate"');
    expect(html).toContain(`aria-label="${messages.leases.renewalNotice.calendar}"`);
    expect(html).toContain(messages.leases.renewalNotice.today);
  });

  it.each([
    ["fr-CA", { common: commonFr, leases: leasesFr, signing: signingFr }],
    ["en-CA", { common: commonEn, leases: leasesEn, signing: signingEn }],
  ] as const)("offers date pickers when recording delivery and a paper answer in %s", (locale, messages) => {
    const sentNotice: ModificationNotice = {
      ...notice,
      state: "SENT",
      sentAt: "2027-01-15T12:00:00Z",
      recipients: [
        { personId: "tenant-1", legalName: "Camille Tremblay" },
        { personId: "tenant-2", legalName: "Alex Martin", receivedOn: "2027-01-16" },
      ],
    };
    const html = render(
      locale,
      messages,
      jsx(RenewalNoticePanel, {
        leaseId: LEASE,
        currentRentCents: 100_000,
        notices: [sentNotice],
      }),
    );
    const calendarLabel = `aria-label="${messages.leases.renewalNotice.calendar}"`;
    expect(html.match(new RegExp(calendarLabel, "g"))).toHaveLength(2);
    expect(html).toContain('name="date"');
    expect(html).toContain(messages.leases.renewalNotice.today);
  });
});
