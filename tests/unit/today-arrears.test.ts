import { type AnchorHTMLAttributes, createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ArrearsPreparation } from "@/features/arrears/components/arrears-preparation";
import { ArrearsWorkflow } from "@/features/arrears/components/arrears-workflow";
import { TodayArrearsCard } from "@/features/arrears/components/today-arrears-card";
import type { ArrearsCase, ArrearsEscalation } from "@/features/arrears/schemas/arrears.schema";

const { fetchToday } = vi.hoisted(() => ({ fetchToday: vi.fn() }));
vi.mock("@/features/arrears/server/arrears.service", () => ({ fetchArrearsToday: fetchToday }));
vi.mock("@/features/portfolio/server/documents.actions", () => ({ downloadAction: vi.fn() }));
vi.mock("@/features/arrears/server/arrears.actions", () => ({
  requestEscalationSigningAction: vi.fn(),
  recordEscalationDeliveryAction: vi.fn(),
  saveFormalDemandDraftAction: vi.fn(),
  savePaymentPlanDraftAction: vi.fn(),
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key, useLocale: () => "en-CA" }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: AnchorHTMLAttributes<HTMLAnchorElement>) => createElement("a", props),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/components/feedback/section-error", () => ({
  SectionError: () => createElement("p", {}, "section-unavailable"),
}));
vi.mock("@/features/arrears/components/today-pause-button", () => ({
  TodayPauseButton: () => createElement("button", { type: "button" }, "pause"),
}));

const arrears: ArrearsCase = {
  id: "0197a000-0000-7000-8000-000000000001",
  leaseId: "0197a000-0000-7000-8000-000000000002",
  unitLabel: "101",
  tenantNames: ["Tenant Example"],
  state: "OPEN",
  openedOn: "2027-01-06",
  oldestDueOn: "2027-01-05",
  daysLate: 22,
  amountAtOpen: { amountCents: 150_000, currency: "CAD" },
  amountDue: { amountCents: 50_000, currency: "CAD" },
  overThreeWeeks: true,
};

describe("Today and private arrears preparation (FR-ARR-01 BR-9)", () => {
  beforeEach(() => {
    fetchToday.mockReset();
  });

  it("opens both preparation routes for the same case and offers pause and legal context", async () => {
    fetchToday.mockResolvedValue([arrears]);
    const html = renderToStaticMarkup(await TodayArrearsCard({ locale: "en-CA" }));
    expect(html).toMatch(/<li\b[^>]*class="[^"]*\brelative\b/);
    const links = [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/g)];
    expect(links.map(([, attributes]) => attributes.match(/href="([^"]*)"/)?.[1])).toEqual([
      `/leases/${arrears.leaseId}`,
      `/payments/arrears/${arrears.id}?kind=plan`,
      `/payments/arrears/${arrears.id}?kind=demand`,
    ]);
    expect(links[0]?.[1]).toContain("after:inset-0");
    expect(links[0]?.[2]).toBe(arrears.unitLabel);
    expect(links[1]?.[1]).toContain("relative z-10");
    expect(links[2]?.[1]).toContain("relative z-10");
    expect(html).toMatch(/gap-2[^>]*\[&amp;&gt;button\]:z-10[^>]*>.*?<button[^>]*aria-label="open"/);
    expect(html).toMatch(/gap-y-2[^>]*\[&amp;&gt;button\]:z-10[^>]*>.*?<button type="button">pause<\/button>/);
  });

  it("returns an expired demand to Today with its proof workflow and no pause control", async () => {
    fetchToday.mockResolvedValue([{ ...arrears, state: "ESCALATED" }]);
    const html = renderToStaticMarkup(await TodayArrearsCard({ locale: "en-CA" }));
    expect(html).toContain(`/payments/arrears/${arrears.id}?kind=demand`);
    expect(html).toContain(`/leases/${arrears.leaseId}`);
    expect(html).not.toContain("?kind=plan");
    expect(html).toContain("DEADLINE_PASSED");
    expect(html).not.toContain(">pause</button>");
  });

  it("shows a proof form to the landlord and the deadline only once there is proof", () => {
    const document = {
      documentId: arrears.id,
      requestId: arrears.leaseId,
      status: "SIGNED",
      recipients: [arrears.leaseId],
    } as const;
    const signed = { ...document, recipients: [...document.recipients] };
    const workflow: ArrearsEscalation = {
      formalDemand: signed,
      deliveries: [],
      recipientNames: { [arrears.leaseId]: "Alex Roy" },
    };
    const before = renderToStaticMarkup(
      createElement(ArrearsWorkflow, {
        caseId: arrears.id,
        kind: "demand",
        workflow,
        document: signed,
      }),
    );
    expect(before).toContain("Alex Roy");
    expect(before).toContain('name="file"');
    expect(before).not.toContain(">deadline");
    const after = renderToStaticMarkup(
      createElement(ArrearsWorkflow, {
        caseId: arrears.id,
        kind: "demand",
        workflow,
        document: { ...signed, status: "DELIVERED", deadline: "2027-02-03" },
      }),
    );
    expect(after).toContain("Feb 3, 2027");
  });

  it("distinguishes an empty queue from an unavailable source", async () => {
    fetchToday.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Unavailable"));
    expect(renderToStaticMarkup(await TodayArrearsCard({ locale: "en-CA" }))).toContain(">empty<");
    expect(renderToStaticMarkup(await TodayArrearsCard({ locale: "en-CA" }))).toContain("section-unavailable");
  });

  it("shows the formal-demand warning before showing rent periods when no reminder was recorded", () => {
    const preparation = {
      arrears,
      businessDate: "2027-01-27",
      rentCharges: [{ dueOn: "2027-01-05", amountCents: 40_000 }],
      reminderRecorded: false,
    };
    const warning = renderToStaticMarkup(
      createElement(ArrearsPreparation, { preparation, kind: "demand", canStart: true }),
    );
    expect(warning).toContain("noReminder");
    expect(warning).toContain("legal-disclaimer");
    expect(warning).not.toContain("rentTotal");
    const draft = renderToStaticMarkup(
      createElement(ArrearsPreparation, {
        preparation: { ...preparation, reminderRecorded: true },
        kind: "demand",
        canStart: true,
      }),
    );
    expect(draft).toContain("rentTotal");
    expect(draft).not.toContain("noReminder");
  });
  it("can reopen the saved demand snapshot alongside the current rent periods", () => {
    const saved = {
      arrears,
      businessDate: "2027-01-27",
      rentCharges: [{ dueOn: "2027-01-05", amountCents: 40_000 }],
      reminderRecorded: false,
      formalDemand: {
        id: arrears.id,
        lines: [{ dueOn: "2027-01-05", amountCents: 150_000 }],
        acknowledgedNoReminder: true,
      },
    };
    const html = renderToStaticMarkup(
      createElement(ArrearsPreparation, { preparation: saved, kind: "demand", canStart: true }),
    );
    expect(html).toContain("savedRent");
    expect(html).toContain("rentTotal");
    expect(html).toContain("1,500.00");
    expect(html).toContain("400.00");
  });
});
