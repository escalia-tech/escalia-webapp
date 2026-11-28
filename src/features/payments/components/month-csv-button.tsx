"use client";

import { Download } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import { monthCsv } from "../lib/month-csv";
import type { PaymentsPage } from "../schemas/payments.schema";

/** Gives the month view to the accountant as a CSV built from what is on screen (FR-LEDG-06 AC-8). */
export function MonthCsvButton({ rows, month }: { rows: PaymentsPage["months"]; month: string }) {
  const t = useTranslations("payments");

  function download() {
    const csv = monthCsv(
      rows,
      [
        t("month.columns.building"),
        t("month.columns.unit"),
        t("month.columns.charged"),
        t("month.columns.received"),
        t("month.columns.difference"),
        t("month.columns.dueOn"),
        t("month.columns.paidOn"),
        t("month.columns.lateDays"),
      ],
      t("month.vacant"),
    );
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `paiements-${month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={download}>
      <Download data-icon="inline-start" aria-hidden />
      {t("month.csv")}
    </Button>
  );
}
