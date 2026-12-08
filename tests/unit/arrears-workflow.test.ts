import { type ComponentProps, createElement } from "react";
import { jsx } from "react/jsx-runtime";

import { IntlProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ArrearsWorkflow } from "@/features/arrears/components/arrears-workflow";
import { arrearsEscalationSchema } from "@/features/arrears/schemas/arrears.schema";

import commonEn from "../../messages/en-CA/common.json";
import paymentsEn from "../../messages/en-CA/payments.json";
import commonFr from "../../messages/fr-CA/common.json";
import paymentsFr from "../../messages/fr-CA/payments.json";

vi.mock("@/i18n/navigation", () => ({ Link: "a" }));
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

function render(locale: "fr-CA" | "en-CA", mail: object, kind: "plan" | "demand" = "demand") {
  const workflow = arrearsEscalationSchema.parse({
    deliveries: [],
    formalDemand: document,
    recipientNames: { [recipientId]: "Alex Roy" },
    emailDeliveries: [{ recipientId, queuedAt, ...mail }],
  });
  if (!workflow.formalDemand) throw new Error("Expected a formal demand fixture");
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
        document: workflow.formalDemand,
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
});
