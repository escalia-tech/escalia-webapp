import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCalendarDate } from "@/lib/dates";

import { comingPayments, type RentSchedule, type ScheduleLine } from "../schemas/schedule.schema";
import { RentChangeForm } from "./rent-change-form";

type Money = (cents: number) => string;

/** BR-10: a prorated line shows its computation, "1 550,00 $ × 16 / 30 jours = 826,67 $". */
async function Computation({ line, money }: { line: ScheduleLine; money: Money }) {
  const t = await getTranslations("leases.schedule");
  if (!line.proration) return null;
  return (
    <span className="text-muted-foreground block text-xs">
      {t("proration", {
        rent: money(line.proration.rentCents),
        days: line.proration.days,
        month: line.proration.daysInMonth,
        amount: money(line.amountCents),
      })}
    </span>
  );
}

/** FR-LEDG-02 section 7: the lease's "Échéancier", the coming periods with their amount and state. */
export async function SchedulePanel({ schedule, leaseId }: { schedule: RentSchedule | null; leaseId?: string }) {
  const [t, locale, format] = await Promise.all([getTranslations("leases.schedule"), getLocale(), getFormatter()]);
  const money: Money = (cents) => format.number(cents / 100, { style: "currency", currency: "CAD" });
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        {schedule === null ? <Callout tone="warning">{t("unavailable")}</Callout> : null}
        {schedule?.items.length === 0 ? <p className="text-muted-foreground">{t("empty")}</p> : null}
        {schedule && schedule.items.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-muted-foreground text-xs">
                <tr>
                  <th className="pr-3 font-normal">{t("columns.dueOn")}</th>
                  <th className="pr-3 font-normal">{t("columns.period")}</th>
                  <th className="pr-3 text-right font-normal">{t("columns.amount")}</th>
                  <th className="font-normal">{t("columns.state")}</th>
                </tr>
              </thead>
              <tbody>
                {schedule.items.map((line) => (
                  <tr key={line.id} className="border-t align-top">
                    <td className="py-2 pr-3 whitespace-nowrap">{formatCalendarDate(line.dueOn, locale)}</td>
                    <td className="py-2 pr-3">
                      {t(`types.${line.type}`)} ·{" "}
                      {t("period", {
                        from: formatCalendarDate(line.periodStart, locale),
                        to: formatCalendarDate(line.periodEnd, locale),
                      })}
                      <Computation line={line} money={money} />
                    </td>
                    <td className="py-2 pr-3 text-right whitespace-nowrap">{money(line.amountCents)}</td>
                    <td className="py-2">
                      <Badge variant={line.state === "POSTED" ? "secondary" : "outline"}>
                        {t(`states.${line.state}`)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {leaseId && schedule && schedule.items.length > 0 ? <RentChangeForm leaseId={leaseId} /> : null}
      </CardContent>
    </Card>
  );
}

/** FR-LEDG-02 section 7: "Prochain loyer" and "Mes prochains paiements" (the next 3) for the tenant. */
export async function TenantSchedule({ schedule }: { schedule: RentSchedule }) {
  const [t, locale, format] = await Promise.all([getTranslations("leases.schedule"), getLocale(), getFormatter()]);
  const money: Money = (cents) => format.number(cents / 100, { style: "currency", currency: "CAD" });
  const coming = comingPayments(schedule, 3);
  const next = coming[0];
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{t("tenant.title")}</CardTitle>
        {next ? (
          <CardDescription>
            {t("tenant.next", { amount: money(next.amountCents), date: formatCalendarDate(next.dueOn, locale) })}
          </CardDescription>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {coming.length === 0 ? <p className="text-muted-foreground">{t("tenant.empty")}</p> : null}
        <ul className="grid gap-2">
          {coming.map((line) => (
            <li key={line.id} className="flex items-start justify-between gap-3 border-t pt-2">
              <span>
                {formatCalendarDate(line.dueOn, locale)}
                <Computation line={line} money={money} />
              </span>
              <span className="font-medium whitespace-nowrap">{money(line.amountCents)}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
