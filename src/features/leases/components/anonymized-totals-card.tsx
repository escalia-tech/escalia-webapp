import { useLocale, useTranslations } from "next-intl";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney } from "@/lib/format";

import type { AnonymizedTotals } from "../schemas/anonymized-totals.schema";

/**
 * FR-PRIV-01 BR-6: the leases anonymized after their retention period, only as totals per year, under the building's
 * leases. Nothing is shown when the building has none.
 */
export function AnonymizedTotalsCard({ totals }: { totals: AnonymizedTotals | null }) {
  const t = useTranslations("leases.anonymized");
  const locale = useLocale();
  if (!totals || totals.years.length === 0) return null;
  const amount = (cents: number | null | undefined) => formatMoney(cents ?? null, locale) ?? t("unavailable");
  return (
    <Card className="mt-4" data-testid="anonymized-totals">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("year")}</TableHead>
              <TableHead className="text-right">{t("leases")}</TableHead>
              <TableHead className="text-right">{t("rentDue")}</TableHead>
              <TableHead className="text-right">{t("rentReceived")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {totals.years.map((one) => (
              <TableRow key={one.year}>
                <TableCell>{one.year}</TableCell>
                <TableCell className="text-right tabular-nums">{one.leases}</TableCell>
                <TableCell className="text-right tabular-nums">{amount(one.rentDue.amountCents)}</TableCell>
                <TableCell className="text-right tabular-nums">{amount(one.rentReceived.amountCents)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
