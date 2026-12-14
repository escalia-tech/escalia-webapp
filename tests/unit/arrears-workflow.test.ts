import { type ComponentProps, createElement } from "react";
import { jsx } from "react/jsx-runtime";

import { IntlProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ArrearsWorkflow } from "@/features/arrears/components/arrears-workflow";
import { ReminderTonePreview } from "@/features/arrears/components/reminder-tone-preview";
import {
  arrearsEscalationSchema,
  canRequestArrearsSignature,
  parseLeaseReminderSettings,
  parseSettings,
  REMINDER_TONES,
} from "@/features/arrears/schemas/arrears.schema";

import commonEn from "../../messages/en-CA/common.json";
import paymentsEn from "../../messages/en-CA/payments.json";
import commonFr from "../../messages/fr-CA/common.json";
import paymentsFr from "../../messages/fr-CA/payments.json";

vi.mock("@/i18n/navigation", () => ({ Link: "a", useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/portfolio/server/documents.actions", () => ({ downloadAction: vi.fn() }));
vi.mock("@/features/arrears/server/arrears.actions", () => ({}));

const recipientId = "0197a000-0000-7000-8000-000000000001";
const queuedAt = "2027-01-18T10:00:00-05:00";
const acceptedAt = "2027-01-18T15:01:02Z";
const confirmedAt = "2027-01-20T14:04:03Z";
const document = {
  documentId: recipientId,
  requestId: recipientId,
  status: "CLOSED",
  recipients: [recipientId],
} as const;
const timestamps = (html: string) => Array.from(html.matchAll(/<time datetime="([^"]+)">/gi), (match) => match[1]);

describe("reminder tone examples (FR-ARR-01)", () => {
  it.each([
    ["fr-CA", paymentsFr],
    ["en-CA", paymentsEn],
  ] as const)("shows three examples for each tone in %s", (locale, payments) => {
    for (const tone of REMINDER_TONES) {
      const html = renderToStaticMarkup(
        jsx(IntlProvider, {
          locale,
          timeZone: "UTC",
          messages: { payments },
          children: jsx(ReminderTonePreview, { tone }),
        }),
      );
      const preview = payments.arrears.threshold.preview;
      expect(html).toContain(preview.title);
      for (const message of Object.values(preview[tone])) expect(html).toContain(message);
      expect(html.match(/<li>/g)).toHaveLength(3);
    }
  });
});

function render(
  locale: "fr-CA" | "en-CA",
  mail: object,
  kind: "plan" | "demand" = "demand",
  paymentPlanProgress?: object,
  demandStatus: "SIGNED" | "CLOSED" = "CLOSED",
) {
  const demand = { ...document, status: demandStatus };
  const workflow = arrearsEscalationSchema.parse({
    deliveries: [],
    formalDemand: kind === "demand" ? demand : undefined,
    paymentPlan: kind === "plan" ? { ...document, paymentPlanProgress } : undefined,
    recipientNames: { [recipientId]: "Alex Roy" },
    emailDeliveries: [{ recipientId, queuedAt, ...mail }],
  });
  const selected = kind === "plan" ? workflow.paymentPlan : workflow.formalDemand;
  if (!selected) throw new Error("Expected an arrears workflow document fixture");
  const messages =
    locale === "fr-CA" ? { common: commonFr, payments: paymentsFr } : { common: commonEn, payments: paymentsEn };
  return renderToStaticMarkup(
    jsx(IntlProvider, {
      locale,
      timeZone: "UTC",
      messages,
      children: createElement(ArrearsWorkflow, {
        caseId: recipientId,
        kind,
        workflow,
        document: selected,
      }),
    } satisfies ComponentProps<typeof IntlProvider>),
  );
}

describe("electronic delivery evidence (FR-ARR-03)", () => {
  it("shows the three distinct recorded instants with localized milestone labels", () => {
    const html = render("fr-CA", { status: "DELIVERED", acceptedAt, confirmedAt });
    expect(html).toContain("Alex Roy");
    expect(html).toContain("Courriel accepté par le fournisseur");
    expect(html).toContain("Réception confirmée");
    expect(timestamps(html)).toEqual([queuedAt, acceptedAt, confirmedAt]);
    expect(html).toMatch(/2027[^<]+15[^<]+UTC/);
  });

  it("does not infer timestamps or tenant confirmation from provider status", () => {
    const html = render("en-CA", { status: "SENT", acceptedAt: null });
    expect(html).toContain("Email accepted by the provider");
    expect(timestamps(html)).toEqual([queuedAt]);
    expect(html).not.toContain("Receipt confirmed");
  });

  it("does not show demand evidence on a payment plan", () => {
    expect(render("en-CA", { status: "QUEUED" }, "plan")).not.toContain("<time");
  });

  it("puts email delivery of a signed demand behind an explicit confirmation trigger", () => {
    const html = render("fr-CA", { status: "QUEUED" }, "demand", undefined, "SIGNED");
    expect(html).toContain('data-slot="alert-dialog-trigger"');
    expect(html).toContain("Envoyer la mise en demeure signée par courriel");
    expect(html).toContain("Alex Roy");
  });

  it("shows translated payment-plan status, amounts, due dates, and instalment states", () => {
    const progress = {
      status: "AT_RISK",
      paidBeyondRegularRentCents: 25_000,
      instalments: [
        {
          dueOn: "2027-01-15",
          amountCents: 50_000,
          cumulativeDueCents: 50_000,
          status: "AT_RISK",
        },
      ],
    };

    const french = render("fr-CA", { status: "QUEUED" }, "plan", progress);
    const english = render("en-CA", { status: "QUEUED" }, "plan", progress);

    expect(french).toContain("Progression des versements");
    expect(french).toContain("Versements au-delà du loyer courant");
    expect(french).toContain("Versement 1");
    expect(french).toContain("En retard — période de grâce");
    expect(english).toContain("Payment-plan progress");
    expect(english).toContain("Instalment 1");
    expect(english).toContain("Overdue — grace period");
  });

  it("parses optional progress and rejects invalid instalment states and amounts", () => {
    const optionalProgress = arrearsEscalationSchema.safeParse({
      deliveries: [],
      paymentPlan: { ...document, paymentPlanProgress: null },
    });
    const invalidProgress = arrearsEscalationSchema.safeParse({
      deliveries: [],
      paymentPlan: {
        ...document,
        paymentPlanProgress: {
          status: "ACTIVE",
          paidBeyondRegularRentCents: -1,
          instalments: [
            {
              dueOn: "2027-01-15",
              amountCents: 0,
              cumulativeDueCents: 0,
              status: "UNKNOWN",
            },
          ],
        },
      },
    });

    expect(optionalProgress.success).toBe(true);
    expect(invalidProgress.success).toBe(false);
  });

  it("allows retrying signature only for missing or retryable workflow states", () => {
    expect(canRequestArrearsSignature(undefined)).toBe(true);
    for (const status of ["DECLINED", "EXPIRED", "WITHDRAWN", "REVIEW_REQUIRED"] as const) {
      expect(canRequestArrearsSignature(status)).toBe(true);
    }
    for (const status of [
      "AWAITING_SIGNATURES",
      "ACTIVE",
      "SIGNED",
      "DELIVERED",
      "DEADLINE_PASSED",
      "CLOSED",
    ] as const) {
      expect(canRequestArrearsSignature(status)).toBe(false);
    }
  });

  it("rejects an invalid inherited reminder tone", () => {
    const form = new FormData();
    form.set("reminderTone", "invalid");

    expect(parseLeaseReminderSettings(form)).toEqual({ ok: false, reason: "reminderTone" });
  });

  it("normalizes personal reminder lines and rejects more than 300 characters", () => {
    const orgSettings = new FormData();
    orgSettings.set("threshold", "10");
    orgSettings.set("reminderTone", "CORDIAL");
    orgSettings.set("personalLine", "  Please use the portal.  ");
    expect(parseSettings(orgSettings)).toEqual({
      ok: true,
      body: {
        thresholdCents: 1000,
        reminderTone: "CORDIAL",
        personalLine: "Please use the portal.",
        remindOnDay1: false,
        remindOnDay5: false,
        remindOnDay10: false,
      },
    });

    const leaseSettings = new FormData();
    leaseSettings.set("personalLine", "  ");
    expect(parseLeaseReminderSettings(leaseSettings)).toEqual({ ok: true, body: { personalLine: null } });

    orgSettings.set("personalLine", "x".repeat(301));
    leaseSettings.set("personalLine", "x".repeat(301));
    expect(parseSettings(orgSettings)).toEqual({ ok: false, reason: "personalLine" });
    expect(parseLeaseReminderSettings(leaseSettings)).toEqual({ ok: false, reason: "personalLine" });
  });
});
