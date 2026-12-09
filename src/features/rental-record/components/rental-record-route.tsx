import { DownloadIcon, ReceiptTextIcon } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { EmptyState } from "@/components/feedback/empty-state";
import { SectionError } from "@/components/feedback/section-error";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LinkTabs } from "@/components/ui/link-tabs";
import { formatCalendarDate } from "@/lib/dates";

import {
  type MonthStatus,
  RECORD_PERIODS,
  type RecordMonth,
  type RecordPeriod,
  type RentalRecord,
  withinGraceShare,
} from "../schemas/rental-record.schema";
import { fetchRentalRecord } from "../server/rental-record.service";
import { MonthNote } from "./month-note";

/** BR-9: neutral labels; only a partial payment stands out, and never with a judgment. */
const BADGE: Record<MonthStatus, "secondary" | "outline" | "destructive"> = {
  ON_TIME: "secondary",
  LATE_1_5: "secondary",
  LATE_6_PLUS: "outline",
  PARTIAL: "outline",
  NOT_TRACKED: "outline",
};

function monthName(format: Awaited<ReturnType<typeof getFormatter>>, month: string): string {
  return format.dateTime(new Date(`${month}-15T12:00:00Z`), { month: "long", year: "numeric" });
}

async function MonthRow({ leaseId, month }: { leaseId: string; month: RecordMonth }) {
  const [t, locale, format] = await Promise.all([getTranslations("leases.record"), getLocale(), getFormatter()]);
  const label = monthName(format, month.month);
  return (
    <li className="grid gap-1 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="capitalize">{label}</strong>
        <Badge variant={BADGE[month.status]}>{t(`status.${month.status}`)}</Badge>
      </div>
      {month.status === "NOT_TRACKED" ? null : (
        <p className="text-muted-foreground text-xs">
          {month.dueOn ? t("due", { date: formatCalendarDate(month.dueOn, locale) }) : null}
          {month.receivedOn ? ` · ${t("received", { date: formatCalendarDate(month.receivedOn, locale) })}` : null}
        </p>
      )}
      <MonthNote leaseId={leaseId} month={month.month} note={month.note ?? null} />
    </li>
  );
}

async function Summary({ record }: { record: RentalRecord }) {
  const t = await getTranslations("leases.record");
  const share = withinGraceShare(record);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("summary.title")}</CardTitle>
        <CardDescription>{t("summary.description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {share === null ? (
          <p className="text-muted-foreground">{t("summary.none")}</p>
        ) : (
          <p className="text-lg font-semibold">
            {t("summary.line", { within: record.onTimeOrWithin5, tracked: record.tracked })}
          </p>
        )}
        <p className="text-muted-foreground text-xs">{t("summary.noScore")}</p>
      </CardContent>
    </Card>
  );
}

async function Download({ period }: { period: RecordPeriod }) {
  const t = await getTranslations("leases.record.download");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form action="/api/bff/rental-record/pdf" method="get" className="grid gap-3 text-sm">
          <input type="hidden" name="period" value={period} />
          <label className="flex items-center gap-2">
            <input type="checkbox" name="includeRent" className="size-4" />
            {t("includeRent")}
          </label>
          <p className="text-muted-foreground text-xs">{t("includeRentHelp")}</p>
          <Button type="submit" className="w-fit">
            <DownloadIcon aria-hidden />
            {t("submit")}
          </Button>
          <p className="text-muted-foreground text-xs">{t("verify")}</p>
        </form>
      </CardContent>
    </Card>
  );
}

/** FR-TEN-05 "Mon dossier de locataire": my rent months on every lease, my notes, and a sealed PDF to share. */
export async function RentalRecordRoute({ period }: { period: RecordPeriod }) {
  const [t, locale, format] = await Promise.all([getTranslations("leases.record"), getLocale(), getFormatter()]);
  const header = (
    <PageHeader
      title={t("title")}
      description={t("description")}
      breadcrumbs={[{ label: t("crumb"), href: "/tenant" }, { label: t("title") }]}
    />
  );
  let record: RentalRecord;
  try {
    record = await fetchRentalRecord(period, locale);
  } catch {
    return (
      <>
        {header}
        <SectionError title={t("title")} />
      </>
    );
  }
  return (
    <>
      {header}
      <LinkTabs
        label={t("periodLabel")}
        current={period}
        tabs={RECORD_PERIODS.map((key) => ({
          key,
          href: `/tenant/record?period=${key}` as `/${string}`,
          label: t(`period.${key}`),
        }))}
      />
      {record.leases.length === 0 ? (
        <EmptyState icon={ReceiptTextIcon} title={t("empty.title")} description={t("empty.description")} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <div className="grid gap-4">
            {record.leases.map((lease) => (
              <Card key={lease.leaseId}>
                <CardHeader>
                  <CardTitle>
                    {lease.city}
                    {lease.postalPrefix ? ` (${lease.postalPrefix})` : ""}
                  </CardTitle>
                  <CardDescription>
                    {t("span", {
                      from: monthName(format, lease.startMonth),
                      to: lease.endMonth ? monthName(format, lease.endMonth) : t("ongoing"),
                    })}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="grid gap-2">
                    {lease.months.toReversed().map((month) => (
                      <MonthRow key={month.month} leaseId={lease.leaseId} month={month} />
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="grid content-start gap-4">
            <Summary record={record} />
            <Download period={period} />
            <Callout tone="info">{t("private")}</Callout>
          </div>
        </div>
      )}
    </>
  );
}
