"use client";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import type { TenantPaymentPlanProgress } from "../schemas/rent-payments.schema";
import { Day, Money } from "./shared";

const STATUS_TONE = {
  ACTIVE: "secondary",
  AT_RISK: "destructive",
  BROKEN: "destructive",
  COMPLETED: "default",
} as const;

export function TenantPaymentPlanCard({ plan }: { plan: TenantPaymentPlanProgress }) {
  const t = useTranslations("payments.rent.paymentPlan");
  if (plan.status === "NONE") return null;

  return (
    <Card aria-labelledby="tenant-payment-plan-title">
      <CardHeader>
        <CardTitle id="tenant-payment-plan-title">{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant={STATUS_TONE[plan.status]}>{t(`status.${plan.status}`)}</Badge>
          <p>
            {t("paidBeyondRent")} <Money cents={plan.paidBeyondRegularRentCents} />
          </p>
        </div>
        {plan.status === "AT_RISK" || plan.status === "BROKEN" ? (
          <Callout tone="warning">{t(`attention.${plan.status}`)}</Callout>
        ) : null}
        {plan.instalments.length > 0 ? (
          <ul className="grid gap-2">
            {plan.instalments.map((instalment) => (
              <li
                key={`${instalment.dueOn}-${instalment.cumulativeDueCents}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
              >
                <div className="grid gap-1">
                  <span>
                    {t("due")} <Day day={instalment.dueOn} />
                  </span>
                  <span className="text-muted-foreground text-sm">
                    {t("amount")} <Money cents={instalment.amountCents} />
                  </span>
                </div>
                <Badge
                  variant={
                    instalment.status === "MISSED" || instalment.status === "AT_RISK" ? "destructive" : "outline"
                  }
                >
                  {t(`instalmentStatus.${instalment.status}`)}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t("noInstalments")}</p>
        )}
      </CardContent>
    </Card>
  );
}
