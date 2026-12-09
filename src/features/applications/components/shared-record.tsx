"use client";

import { HistoryIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";

import type { SharedRecord } from "../schemas/applications.schema";

const TONE = {
  ON_TIME: "default",
  LATE_1_5: "secondary",
  LATE_6_PLUS: "destructive",
  PARTIAL: "destructive",
  NOT_TRACKED: "outline",
} as const;

/**
 * FR-TEN-05 BR-6, BR-7: the history the applicant attached, as Escalia generated it, while their consent holds; only
 * "withdrawn" once they took it back. Escalia shows the months as recorded and rates no one.
 */
export function SharedRecordView({ record }: { record: SharedRecord }) {
  const t = useTranslations("applications.landlord.detail.record");
  const format = useFormatter();
  const day = (value: string) => format.dateTime(new Date(value), { dateStyle: "long" });
  const month = (value: string) =>
    format.dateTime(new Date(`${value}-15T12:00:00Z`), { month: "long", year: "numeric" });
  const money = (cents: number) => format.number(cents / 100, { style: "currency", currency: "CAD" });

  if (record.state === "WITHDRAWN") {
    return (
      <p className="text-muted-foreground flex items-center gap-2 text-sm">
        <HistoryIcon aria-hidden className="size-4" />
        {record.withdrawnAt ? t("withdrawnOn", { date: day(record.withdrawnAt) }) : t("withdrawn")}
      </p>
    );
  }
  return (
    <div className="grid gap-3 rounded-md border p-3 text-sm">
      <p className="flex flex-wrap items-center gap-2">
        <HistoryIcon aria-hidden className="size-4" />
        <span className="font-medium">{t("provided")}</span>
        {record.generatedAt ? (
          <span className="text-muted-foreground">· {t("generated", { date: day(record.generatedAt) })}</span>
        ) : null}
      </p>
      <p>
        {record.tracked
          ? t("summary", { within: record.onTimeOrWithin5 ?? 0, tracked: record.tracked })
          : t("noneTracked")}{" "}
        <span className="text-muted-foreground text-xs">{t("noScore")}</span>
      </p>
      {record.leases.map((lease) => (
        <div key={`${lease.postalPrefix}-${lease.startMonth}`} className="grid gap-1">
          <p className="font-medium">
            {t("lease", {
              city: lease.city,
              prefix: lease.postalPrefix,
              from: month(lease.startMonth),
              to: lease.endMonth ? month(lease.endMonth) : t("ongoing"),
            })}
          </p>
          <ul className="grid gap-1">
            {lease.months.map((one) => (
              <li key={one.month} className="flex flex-wrap items-center gap-2">
                <span className="w-36 capitalize">{month(one.month)}</span>
                <Badge variant={TONE[one.status]}>{t(`status.${one.status}`)}</Badge>
                {one.dueCents !== null && one.dueCents !== undefined ? (
                  <span className="text-muted-foreground text-xs">{money(one.dueCents)}</span>
                ) : null}
                {one.note ? (
                  <span className="text-muted-foreground text-xs italic">{t("note", { note: one.note })}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="text-muted-foreground text-xs">{t("audited")}</p>
    </div>
  );
}
