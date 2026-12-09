import { beforeEach, describe, expect, it, vi } from "vitest";

import { paymentPlanDraft } from "@/features/arrears/lib/payment-plan-draft";
import {
  arrearsCaseListSchema,
  outcomeOf,
  parseLeaseReminderSettings,
  parsePause,
  parseSettings,
  parseThreshold,
} from "@/features/arrears/schemas/arrears.schema";
import { isSelfHelpBlocked } from "@/lib/self-help";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
vi.mock("@/server/config/env", () => ({ getServerEnv: () => ({ bffBaseUrl: "http://bff.test" }) }));

const CASE = "0197a000-0000-7000-8000-000000000001";
const LEASE = "0197a000-0000-7000-8000-000000000002";
const CAD = (amountCents: number) => ({ amountCents, currency: "CAD" });
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const urlOf = (fetcher: ReturnType<typeof answer>, call = 0) => (fetcher.mock.calls[call] as unknown as [URL])[0];
const bodyOf = (fetcher: ReturnType<typeof answer>, call = 0) =>
  JSON.parse(String((fetcher.mock.calls[call] as unknown as [URL, RequestInit])[1].body));

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

const arrears = {
  id: CASE,
  leaseId: LEASE,
  unitLabel: "101",
  tenantNames: ["Alex Roy"],
  state: "OPEN",
  openedOn: "2027-01-12",
  oldestDueOn: "2027-01-05",
  daysLate: 7,
  amountAtOpen: CAD(150000),
  amountDue: CAD(150000),
  overThreeWeeks: false,
};

describe("what a landlord types about an arrears case (FR-ARR-01)", () => {
  it("reads a pause until a day, or until resumed", () => {
    expect(parsePause(form({}))).toEqual({ ok: true, body: {} });
    expect(parsePause(form({ until: " " }))).toEqual({ ok: true, body: {} });
    expect(parsePause(form({ until: "2027-01-20" }))).toEqual({ ok: true, body: { until: "2027-01-20" } });
    expect(parsePause(form({ until: "demain" }))).toEqual({ ok: false, reason: "until" });
  });

  it("reads the threshold in dollars, from 0 to 100 $", () => {
    expect(parseThreshold(form({ threshold: "10" }))).toEqual({ ok: true, body: { thresholdCents: 1000 } });
    expect(parseThreshold(form({ threshold: "12,50" }))).toEqual({ ok: true, body: { thresholdCents: 1250 } });
    expect(parseThreshold(form({ threshold: "0" }))).toEqual({ ok: true, body: { thresholdCents: 0 } });
    expect(parseThreshold(form({ threshold: "100.01" }))).toEqual({ ok: false, reason: "threshold" });
    expect(parseThreshold(form({ threshold: "-1" }))).toEqual({ ok: false, reason: "threshold" });
    expect(parseThreshold(form({}))).toEqual({ ok: false, reason: "threshold" });
  });

  it("preserves threshold-only submissions and sends all selected reminder steps", () => {
    expect(parseSettings(form({ threshold: "10" }))).toEqual({ ok: true, body: { thresholdCents: 1000 } });
    expect(
      parseSettings(form({ threshold: "10", reminderTone: "FERME", personalLine: " Merci. ", remindOnDay5: "on" })),
    ).toEqual({
      ok: true,
      body: {
        thresholdCents: 1000,
        reminderTone: "FERME",
        personalLine: "Merci.",
        remindOnDay1: false,
        remindOnDay5: true,
        remindOnDay10: false,
      },
    });
    expect(parseSettings(form({ threshold: "10", reminderTone: "UNKNOWN" }))).toEqual({
      ok: false,
      reason: "reminderTone",
    });
    expect(parseSettings(form({ threshold: "10", reminderTone: "FERME" }))).toEqual({
      ok: false,
      reason: "personalLine",
    });
  });

  it("keeps inherited lease settings distinct from explicitly disabled reminders", () => {
    expect(
      parseLeaseReminderSettings(
        form({
          reminderTone: "FERME",
          remindOnDay1: "disabled",
          remindOnDay5: "inherit",
          remindOnDay10: "enabled",
        }),
      ),
    ).toEqual({ ok: true, body: { reminderTone: "FERME", remindOnDay1: false, remindOnDay10: true } });
    expect(parseLeaseReminderSettings(form({ reminderTone: "inherit" }))).toEqual({ ok: true, body: {} });
    expect(parseLeaseReminderSettings(form({ remindOnDay1: "maybe" }))).toEqual({ ok: false, reason: "reminderSteps" });
  });

  it("reads the cases and the answers of the core", () => {
    expect(arrearsCaseListSchema.parse({ items: [arrears] }).items[0]?.daysLate).toBe(7);
    expect(outcomeOf({ ok: true })).toEqual({ status: "done" });
    expect(outcomeOf({ ok: false, code: "arrears.case.not_open", message: "Non" })).toEqual({
      status: "refused",
      message: "Non",
    });
    expect(isSelfHelpBlocked("text.self_help_blocked")).toBe(true);
    expect(isSelfHelpBlocked(undefined)).toBe(false);
  });
});

describe("the arrears calls to the BFF (FR-ARR-01)", () => {
  beforeEach(() => {
    revalidatePath.mockClear();
    vi.unstubAllGlobals();
  });

  it("reads the cases and the threshold, or nothing when the core cannot answer", async () => {
    const { fetchArrearsCases, fetchArrearsSettings } = await import("@/features/arrears/server/arrears.service");
    const cases = answer(200, { items: [arrears] });
    vi.stubGlobal("fetch", cases);
    expect(await fetchArrearsCases("fr-CA")).toHaveLength(1);
    expect(await fetchArrearsCases("fr-CA", LEASE)).toHaveLength(1);
    expect(urlOf(cases, 1).searchParams.get("leaseId")).toBe(LEASE);
    expect(await fetchArrearsCases("fr-CA", "nope")).toBeNull();
    vi.stubGlobal("fetch", answer(200, { thresholdCents: 1000 }));
    expect(await fetchArrearsSettings("fr-CA")).toEqual({ thresholdCents: 1000 });
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await fetchArrearsCases("fr-CA")).toBeNull();
    expect(await fetchArrearsSettings("fr-CA")).toBeNull();
  });

  it("pauses, resumes and sets the threshold, refusing what the form can check", async () => {
    const service = await import("@/features/arrears/server/arrears.service");
    const fetcher = answer(200, arrears);
    vi.stubGlobal("fetch", fetcher);
    expect(await service.pauseCase("nope", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.pauseCase(CASE, form({ until: "x" }), "fr-CA")).toEqual({
      status: "invalid",
      reason: "until",
    });
    expect(await service.resumeCase("nope", "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.updateThreshold(form({ threshold: "200" }), "fr-CA")).toEqual({
      status: "invalid",
      reason: "threshold",
    });
    expect(fetcher).not.toHaveBeenCalled();

    expect(await service.pauseCase(CASE, form({ until: "2027-01-20" }), "fr-CA")).toEqual({ status: "done" });
    expect(urlOf(fetcher).pathname).toBe(`/actions/pause-arrears-case/${CASE}`);
    expect(bodyOf(fetcher)).toEqual({ until: "2027-01-20" });
    expect(await service.resumeCase(CASE, "fr-CA")).toEqual({ status: "done" });
    expect(urlOf(fetcher, 1).pathname).toBe(`/actions/resume-arrears-case/${CASE}`);
    expect(await service.updateThreshold(form({ threshold: "5" }), "fr-CA")).toEqual({ status: "done" });
    expect(bodyOf(fetcher, 2)).toEqual({ thresholdCents: 500 });
  });

  it("reads and replaces lease overrides through the BFF, preserving an explicit false", async () => {
    const service = await import("@/features/arrears/server/arrears.service");
    const fetcher = answer(200, { remindOnDay1: false, remindOnDay5: null });
    vi.stubGlobal("fetch", fetcher);
    expect(await service.fetchLeaseReminderSettings(LEASE, "fr-CA")).toEqual({
      remindOnDay1: false,
      remindOnDay5: null,
    });
    expect(urlOf(fetcher).pathname).toBe(`/pages/lease-reminder-settings/${LEASE}`);
    expect(await service.updateLeaseReminderSettings(LEASE, form({ remindOnDay1: "disabled" }), "fr-CA")).toEqual({
      status: "done",
    });
    expect(urlOf(fetcher, 1).pathname).toBe(`/actions/set-lease-reminder-tone/${LEASE}`);
    expect(bodyOf(fetcher, 1)).toEqual({ remindOnDay1: false });
  });

  it("refreshes the payments page and the lease only when it worked", async () => {
    const actions = await import("@/features/arrears/server/arrears.actions");
    vi.stubGlobal("fetch", answer(200, arrears));
    expect((await actions.pauseArrearsCaseAction(CASE, form({}))).status).toBe("done");
    expect((await actions.resumeArrearsCaseAction(CASE)).status).toBe("done");
    expect((await actions.updateArrearsThresholdAction(form({ threshold: "10" }))).status).toBe("done");
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/payments", "page");
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/leases/[leaseId]", "page");
    revalidatePath.mockClear();
    vi.stubGlobal("fetch", answer(403, { code: "arrears.settings.owner_only", detail: "Propriétaire seulement" }));
    expect(await actions.updateArrearsThresholdAction(form({ threshold: "10" }))).toEqual({
      status: "refused",
      message: "Propriétaire seulement",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("arrears escalation preparation (FR-ARR-01 BR-9, FR-ARR-02 BR-2)", () => {
  it("uses exact cents, preserves the due day, and keeps instalments within the outstanding balance", () => {
    expect(paymentPlanDraft("100,01", 3, "2027-01-31", "2027-01-30", 10_001)).toEqual([
      { dueOn: "2027-01-31", amountCents: 3334 },
      { dueOn: "2027-02-28", amountCents: 3334 },
      { dueOn: "2027-03-31", amountCents: 3333 },
    ]);
    expect(paymentPlanDraft("100", 1, "2029-02-28", "2028-02-29", 10_000)).toHaveLength(1);
    expect(paymentPlanDraft("100", 1, "2029-03-01", "2028-02-29", 10_000)).toEqual([]);
    for (const [amount, count, date] of [
      ["100.02", 3, "2027-01-31"],
      ["100.01", 13, "2027-01-31"],
      ["100.01", 2, "2027-01-29"],
      ["100.01", 2, "2027-02-30"],
      ["100.01", 2, "2028-01-30"],
      ["0.01", 2, "2027-01-31"],
    ] as const) {
      expect(paymentPlanDraft(amount, count, date, "2027-01-30", 10_001)).toEqual([]);
    }
  });

  it("loads the Today queue and the exact case preparation through the BFF", async () => {
    const { fetchArrearsToday, fetchArrearsPreparation } = await import("@/features/arrears/server/arrears.service");
    const queue = answer(200, { items: [arrears] });
    vi.stubGlobal("fetch", queue);
    expect(await fetchArrearsToday("fr-CA")).toEqual([arrears]);
    expect(urlOf(queue).pathname).toBe("/pages/today");

    const draft = {
      arrears,
      businessDate: "2027-01-20",
      reminderRecorded: false,
      rentCharges: [{ dueOn: "2027-01-05", amountCents: 150_000 }],
    };
    const preview = answer(200, draft);
    vi.stubGlobal("fetch", preview);
    expect(await fetchArrearsPreparation(CASE, "fr-CA")).toEqual(draft);
    expect(urlOf(preview).pathname).toBe(`/pages/arrears-preparation/${CASE}`);
    vi.stubGlobal("fetch", answer(422, { code: "arrears.case.preparation_unavailable" }));
    await expect(fetchArrearsPreparation(CASE, "fr-CA")).rejects.toMatchObject({ status: 422, retryable: false });
    vi.unstubAllGlobals();
  });
  it("validates draft inputs and sends the selected case and warning acknowledgement", async () => {
    const service = await import("@/features/arrears/server/arrears.service");
    const fetcher = answer(200, {});
    vi.stubGlobal("fetch", fetcher);
    expect(await service.savePaymentPlanDraft(CASE, [], "fr-CA")).toEqual({ status: "invalid", reason: "instalments" });
    expect(fetcher).not.toHaveBeenCalled();
    const instalments = [{ dueOn: "2027-02-01", amountCents: 50_000 }];
    expect(await service.savePaymentPlanDraft(CASE, instalments, "fr-CA")).toEqual({ status: "done" });
    expect(urlOf(fetcher).pathname).toBe(`/actions/save-payment-plan-draft/${CASE}`);
    expect(bodyOf(fetcher)).toEqual({ instalments });

    expect(
      await service.saveFormalDemandDraft(
        CASE,
        true,
        instalments,
        { introduction: "Veuillez appeler.", closing: "" },
        "fr-CA",
      ),
    ).toEqual({ status: "done" });
    expect(urlOf(fetcher, 1).pathname).toBe(`/actions/save-formal-demand-draft/${CASE}`);
    expect(bodyOf(fetcher, 1)).toEqual({
      acknowledgeNoReminder: true,
      reviewedRent: instalments,
      introduction: "Veuillez appeler.",
      closing: "",
    });
    vi.unstubAllGlobals();
  });
});
