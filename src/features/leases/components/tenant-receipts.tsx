import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCalendarDate } from "@/lib/dates";

import type { ReceiptList, StatementList } from "../schemas/receipts.schema";
import { DocumentLinkButton } from "./document-link-button";

/** FR-LEDG-03, FR-TEN-03: "Mes reçus", the receipts of the lease and the tenant's own yearly statements. */
export async function TenantReceipts({
  leaseId,
  receipts,
  statements,
}: {
  leaseId: string;
  receipts: ReceiptList | null;
  statements: StatementList | null;
}) {
  const [t, locale, format] = await Promise.all([getTranslations("leases.receipts"), getLocale(), getFormatter()]);
  const money = (cents: number) => format.number(cents / 100, { style: "currency", currency: "CAD" });
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{t("tenant.title")}</CardTitle>
        <CardDescription>{t("tenant.description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {receipts === null ? <Callout tone="warning">{t("unavailable")}</Callout> : null}
        {receipts?.items.length === 0 ? <p className="text-muted-foreground">{t("empty")}</p> : null}
        <ul className="grid gap-2">
          {receipts?.items.map((one) => (
            <li key={one.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
              <span>
                <strong>{one.number}</strong> · {formatCalendarDate(one.paymentDate, locale)} ·{" "}
                {money(one.amount.amountCents)}
                {one.voidedAt ? <span className="text-destructive"> · {t("voidedShort")}</span> : null}
              </span>
              <DocumentLinkButton leaseId={leaseId} documentId={one.documentId} label={t("open")} />
            </li>
          ))}
          {statements?.items.map((one) => (
            <li key={one.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
              <span>
                <strong>{t("tenant.statement", { year: one.year })}</strong> · {money(one.totalPaid.amountCents)}
              </span>
              <DocumentLinkButton leaseId={leaseId} documentId={one.documentId} label={t("open")} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
