"use client";

import { useState, useTransition } from "react";

import { useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { downloadAction } from "@/features/portfolio/server/documents.actions";
import { formatCalendarDate } from "@/lib/dates";

import { type ReceiptList, type ReceiptOutcome, type StatementList, statementYears } from "../schemas/receipts.schema";
import { generateStatementsAction, resendReceiptAction } from "../server/receipts.actions";

type Message = { tone: "success" | "danger"; text: string };

/**
 * FR-LEDG-03: the receipts of the lease's payments and the yearly statements of rent paid, below the ledger. A
 * receipt is made by itself when a payment is recorded; the landlord opens it, sends it again, or makes the
 * statements of a year that has ended.
 */
export function ReceiptsPanel({
  leaseId,
  receipts,
  statements,
  names,
}: {
  leaseId: string;
  receipts: ReceiptList | null;
  statements: StatementList | null;
  names: Record<string, string>;
}) {
  const t = useTranslations("leases.receipts");
  const locale = useLocale();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<Message>();
  const money = (cents: number) =>
    new Intl.NumberFormat(locale, { style: "currency", currency: "CAD" }).format(cents / 100);

  const open = (documentId: string) =>
    start(async () => {
      const outcome = await downloadAction(documentId);
      if (outcome.status === "link") {
        window.open(outcome.url, "_blank", "noopener,noreferrer");
        return;
      }
      setMessage({ tone: "danger", text: t("openFailed") });
    });
  const report = (outcome: ReceiptOutcome, done: string) => {
    if (outcome.status === "done") setMessage({ tone: "success", text: done });
    else if (outcome.status === "invalid") setMessage({ tone: "danger", text: t(`problems.${outcome.reason}`) });
    else setMessage({ tone: "danger", text: outcome.message ?? t("problems.refused") });
  };

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        <div aria-live="polite">{message ? <Callout tone={message.tone}>{message.text}</Callout> : null}</div>
        {receipts === null ? <Callout tone="warning">{t("unavailable")}</Callout> : null}
        {receipts?.items.length === 0 ? <p className="text-muted-foreground">{t("empty")}</p> : null}
        {receipts && receipts.items.length > 0 ? (
          <ul className="grid gap-2">
            {receipts.items.map((one) => (
              <li
                key={one.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
                data-testid="lease-receipt"
              >
                <span>
                  <strong>{one.number}</strong> · {formatCalendarDate(one.paymentDate, locale)} ·{" "}
                  {money(one.amount.amountCents)}
                  {one.voidedAt ? (
                    <span className="text-destructive"> · {t("voided", { reason: one.voidReason ?? "" })}</span>
                  ) : null}
                </span>
                <span className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() => open(one.documentId)}
                  >
                    {t("open")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    onClick={() => start(async () => report(await resendReceiptAction(leaseId, one.id), t("resent")))}
                  >
                    {t("resend")}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <h3 className="font-medium">{t("statements.title")}</h3>
        <p className="text-muted-foreground">{t("statements.description")}</p>
        {statements?.items.length === 0 ? <p className="text-muted-foreground">{t("statements.empty")}</p> : null}
        {statements && statements.items.length > 0 ? (
          <ul className="grid gap-2">
            {statements.items.map((one) => (
              <li key={one.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
                <span>
                  <strong>{one.year}</strong> · {names[one.personId] ?? ""} · {money(one.totalPaid.amountCents)}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => open(one.documentId)}
                >
                  {t("open")}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <form
          className="flex flex-wrap items-end gap-2"
          action={(data) =>
            start(async () => report(await generateStatementsAction(leaseId, data), t("statements.generated")))
          }
        >
          <label htmlFor={`${leaseId}-statement-year`} className="grid gap-1">
            {t("statements.year")}
            <NativeSelect
              id={`${leaseId}-statement-year`}
              name="year"
              defaultValue={String(new Date().getFullYear() - 1)}
            >
              {statementYears(new Date().getFullYear()).map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </NativeSelect>
          </label>
          <Button type="submit" variant="outline" disabled={pending}>
            {t("statements.generate")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
