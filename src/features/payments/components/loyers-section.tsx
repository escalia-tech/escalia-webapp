import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState } from "@/server/bff-pages/failure";

import type { CellStatus } from "../schemas/payments.schema";
import { fetchLoyers } from "../server/payments.service";

const TONE: Record<CellStatus, "default" | "secondary" | "destructive" | "outline"> = {
  PAID: "secondary",
  PAID_LATE: "outline",
  PARTIAL: "outline",
  UNPAID: "destructive",
  NO_LEASE: "outline",
  UNAVAILABLE: "outline",
};

/** The rent of one building over the last twelve months: every cell says its state in words (FR-LEDG-06 BR-6). */
export async function LoyersSection({ buildingId }: { buildingId: string }) {
  const [t, tPayments, locale] = await Promise.all([
    getTranslations("payments.loyers"),
    getTranslations("payments"),
    getLocale(),
  ]);
  const detail = (late: { dueOn: string; paidOn: string }) => t("detail", { due: late.dueOn, paid: late.paidOn });
  try {
    const grid = await fetchLoyers(buildingId, locale);
    if (grid.units.length === 0) return <Callout tone="info">{t("empty")}</Callout>;
    return (
      <section aria-labelledby="loyers-title" className="grid gap-3">
        <div>
          <h2 id="loyers-title" className="text-lg font-semibold">
            {t("title")}
          </h2>
          <p className="text-muted-foreground text-sm">{t("description")}</p>
        </div>
        {grid.unavailable.length > 0 ? (
          <Callout tone="warning">
            {tPayments("partial", {
              sources: grid.unavailable
                .map((source) => (tPayments.has(`sources.${source}`) ? tPayments(`sources.${source}`) : source))
                .join(", "),
            })}
          </Callout>
        ) : null}
        <Table>
          <caption className="sr-only">{t("caption")}</caption>
          <TableHeader>
            <TableRow>
              <TableHead>{t("unit")}</TableHead>
              {grid.months.map((month) => (
                <TableHead key={month}>{month}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {grid.units.map((unit) => (
              <TableRow key={unit.unitId}>
                <TableCell className="font-medium">{unit.label}</TableCell>
                {unit.cells.map((cell, index) => (
                  <TableCell key={grid.months[index]}>
                    <Badge
                      variant={TONE[cell]}
                      tabIndex={unit.late?.[index] ? 0 : undefined}
                      title={unit.late?.[index] ? detail(unit.late[index]) : undefined}
                    >
                      {unit.late?.[index]
                        ? t("status.PAID_LATE", { days: unit.late[index].lateDays })
                        : t(`status.${cell}`)}
                    </Badge>
                    {unit.late?.[index] ? <span className="sr-only">{detail(unit.late[index])}</span> : null}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, `/buildings/${buildingId}?tab=loyers`);
    return <Callout tone="warning">{tPayments(`states.${failureState(error)}`)}</Callout>;
  }
}
