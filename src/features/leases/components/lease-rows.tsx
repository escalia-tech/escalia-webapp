import { useLocale, useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/format";

import type { LeasesByBuilding } from "../schemas/leases.schema";

/** What the payments page knows about each lease. Missing money stays distinct from a zero balance. */
export type LeaseMoney = Map<string, { balanceCents: number | null | undefined; daysLate: number | null | undefined }>;

/** The leases of one group as links; known zero balances remain visible and missing balances are explicit. */
export function LeaseRows({
  leases,
  className,
  money,
}: {
  leases: LeasesByBuilding[number]["leases"];
  className?: string;
  money?: LeaseMoney;
}) {
  const t = useTranslations("leases");
  const locale = useLocale();
  return (
    <ul className={`grid gap-2 ${className ?? ""}`}>
      {leases.map((lease) => {
        const figures = money?.get(lease.id);
        const balance = figures?.balanceCents == null ? null : formatMoney(figures.balanceCents, locale);
        return (
          <li key={lease.id}>
            <Link
              href={`/leases/${lease.id}` as `/${string}`}
              className="hover:bg-muted block min-h-11 rounded-lg border p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm">
                  <span className="font-medium">{t("byBuilding.unit", { label: lease.unitLabel })}</span>
                  {" · "}
                  {lease.tenants.join(", ") || t("noTenant")}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {money ? (
                    <span className="text-sm tabular-nums">
                      {balance === null ? t("rows.balanceUnavailable") : t("rows.balance", { amount: balance })}
                    </span>
                  ) : null}
                  {figures?.daysLate ? (
                    <Badge variant="destructive">{t("rows.late", { days: figures.daysLate })}</Badge>
                  ) : null}
                  <Badge variant="outline">{t(`status.${lease.status}`)}</Badge>
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
