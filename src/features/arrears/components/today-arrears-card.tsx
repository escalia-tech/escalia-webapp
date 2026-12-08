import { getTranslations } from "next-intl/server";

import { SectionError } from "@/components/feedback/section-error";
import { RuleChip } from "@/components/legal/rule-chip";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/format";
import { settle } from "@/server/bff-pages/sections";

import { fetchArrearsToday } from "../server/arrears.service";
import { TodayPauseButton } from "./today-pause-button";

export async function TodayArrearsCard({ locale }: { locale: string }) {
  const [t, arrears, cases] = await Promise.all([
    getTranslations("payments.arrears.today"),
    getTranslations("payments.arrears"),
    settle(fetchArrearsToday(locale)),
  ]);
  if (!cases.ok) return <SectionError title={t("title")} />;

  return (
    <Card className="mt-4" id="today-arrears">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {cases.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("empty")}</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {cases.value.map((one) => (
              <li key={one.id} className="grid gap-3 p-3 sm:flex sm:justify-between">
                <div className="grid min-w-0 items-start gap-1">
                  <Link href={`/leases/${one.leaseId}`} className="font-medium underline">
                    {one.unitLabel || t("lease")}
                  </Link>
                  <p className="text-muted-foreground text-sm">{one.tenantNames.join(", ")}</p>
                  <p className="text-sm">
                    {t("balance", {
                      amount: formatMoney(one.amountDue.amountCents, locale) ?? "",
                      days: one.daysLate,
                    })}
                  </p>
                  {one.overThreeWeeks ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="destructive">{arrears("threeWeeks")}</Badge>
                      <RuleChip rule="arrearsTermination" />
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {one.state === "ESCALATED" ? (
                    <Link className="text-sm underline" href={`/payments/arrears/${one.id}?kind=demand`}>
                      {arrears("workflow.status.DEADLINE_PASSED")}
                    </Link>
                  ) : (
                    <>
                      <Link className="text-sm underline" href={`/payments/arrears/${one.id}?kind=plan`}>
                        {t("plan")}
                      </Link>
                      <Link className="text-sm underline" href={`/payments/arrears/${one.id}?kind=demand`}>
                        {t("demand")}
                      </Link>
                      <TodayPauseButton arrears={one} />
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
