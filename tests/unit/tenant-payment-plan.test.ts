import { type ComponentProps, createElement } from "react";

import { type AbstractIntlMessages, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { TenantPaymentPlanCard } from "@/features/rent-payments/components/tenant-payment-plan-card";
import type { TenantPaymentPlanProgress } from "@/features/rent-payments/schemas/rent-payments.schema";

import englishPayments from "../../messages/en-CA/payments.json";

const messages: AbstractIntlMessages = { payments: englishPayments };

const plan: TenantPaymentPlanProgress = {
  leaseId: "0197a000-0000-7000-8000-000000000001",
  status: "ACTIVE",
  paidBeyondRegularRentCents: 5000,
  instalments: [{ dueOn: "2027-01-15", amountCents: 5000, cumulativeDueCents: 5000, status: "PENDING" }],
};

function showPlan(value: TenantPaymentPlanProgress) {
  const providerProps = {
    locale: "en-CA",
    timeZone: "America/Toronto",
    messages,
  } as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, providerProps, createElement(TenantPaymentPlanCard, { plan: value })),
  );
}

describe("tenant payment plan progress (FR-ARR-02)", () => {
  it("shows the signed schedule independently from regular rent", () => {
    const html = showPlan(plan);

    expect(html).toContain("Payment plan progress");
    expect(html).toContain("Plan active");
    expect(html).toContain("Payments recorded beyond regular rent:");
    expect(html).toContain("Upcoming");
    expect(html).toContain("Due:");
    expect(html).toContain("Instalment:");
    expect(html).toContain("Plan instalments are separate from regular rent, which remains due.");
  });

  it("shows the grace-period state and does not invent a plan for NONE", () => {
    const atRisk = showPlan({
      ...plan,
      status: "AT_RISK",
      instalments: plan.instalments.map((item) => ({ ...item, status: "AT_RISK" })),
    });
    expect(atRisk).toContain("Payment overdue — grace period");
    expect(atRisk).toContain("A scheduled instalment is overdue and still within its grace period.");

    expect(showPlan({ ...plan, status: "NONE", instalments: [] })).toBe("");
  });
});
