import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { fetchRenewalCalendar } from "@/features/arrears/server/renewals.service";
import { Link } from "@/i18n/navigation";

import { quebecToday, type RenewalStatus, upcomingRenewals } from "../schemas/renewals";

const BADGE: Record<Exclude<RenewalStatus, "passed">, "default" | "secondary" | "outline"> = {
  open: "default",
  upcoming: "secondary",
  dateRequired: "outline",
};

/**
 * FR-REN-01: the leases whose renewal notice is due or coming, on the leases page (no menu of its own). The
 * windows come from the core's rule pack; the section stays out of the way when the calendar is empty or fails.
 */
export async function RenewalsSection() {
  const [t, locale, format] = await Promise.all([getTranslations("leases.renewals"), getLocale(), getFormatter()]);
  const calendar = await fetchRenewalCalendar(locale).catch(() => undefined);
  if (!calendar) {
    return <p className="text-muted-foreground text-sm">{t("unavailable")}</p>;
  }
  const rows = upcomingRenewals(calendar.items, quebecToday());
  if (rows.length === 0) return null;
  const day = (iso: string) => format.dateTime(new Date(`${iso}T12:00:00Z`), { dateStyle: "medium", timeZone: "UTC" });
  const openCount = rows.filter((row) => row.status === "open").length;
  return (
    <details className="rounded-lg border" open={openCount > 0}>
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-3 p-4 text-sm font-medium">
        <span>{t("title")}</span>
        <span className="text-muted-foreground font-normal">{t("count", { open: openCount, total: rows.length })}</span>
      </summary>
      <div className="grid gap-2 p-4 pt-0">
        <p className="text-muted-foreground text-sm">{t("hint")}</p>
        <ul className="grid gap-2">
          {rows.map((row) => (
            <li key={row.leaseId}>
              <Link
                href={`/leases/${row.leaseId}` as `/${string}`}
                className="hover:bg-muted block min-h-11 rounded-lg border p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm">
                    <span className="font-medium">{`${row.buildingCode} · ${row.unitLabel}`}</span>
                    {row.termEnd ? ` · ${t("termEnd", { date: day(row.termEnd) })}` : null}
                  </span>
                  <Badge variant={BADGE[row.status as Exclude<RenewalStatus, "passed">]}>
                    {t(`status.${row.status as Exclude<RenewalStatus, "passed">}`)}
                  </Badge>
                </div>
                <p className="text-muted-foreground mt-1 text-sm">
                  {row.landlordWindowStart && row.landlordWindowEnd
                    ? t("window", { start: day(row.landlordWindowStart), end: day(row.landlordWindowEnd) })
                    : t("dateRequiredHint")}
                </p>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground text-xs">{t("source", { version: rows[0]?.packVersion ?? "" })}</p>
      </div>
    </details>
  );
}
