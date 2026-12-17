import { getFormatter, getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";

import type { TenantNotice } from "../schemas/renewal-notices.schema";

/** A calendar date of the core (yyyy-mm-dd) read as that day, whatever the server's time zone. */
function day(value: string): Date {
  return new Date(`${value}T12:00:00`);
}

/**
 * FR-TEN-01 AC-5: first in "À faire", the notices of modification this tenant still has to answer (FR-REN-04), each
 * with the proposed rent, the date it takes effect and the reply deadline once the notice is received.
 */
export async function TenantNoticesToAnswer({ leaseId, notices }: { leaseId: string; notices: TenantNotice[] }) {
  if (notices.length === 0) return null;
  const [t, format] = await Promise.all([getTranslations("leases.tenantRenewalNotice"), getFormatter()]);
  const money = (cents: number) => format.number(cents / 100, { style: "currency", currency: "CAD" });
  const date = (value: string) => format.dateTime(day(value), { dateStyle: "long" });
  return (
    <Card data-testid="tenant-notices-to-answer">
      <CardHeader>
        <CardTitle>{t("toAnswer.title")}</CardTitle>
        <CardDescription>{t("toAnswer.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-3">
          {notices.map((notice) => (
            <li
              key={notice.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm"
            >
              <div className="grid gap-1">
                <div className="font-medium">{t("title", { number: notice.number })}</div>
                <div>
                  {t("toAnswer.summary", {
                    rent: money(notice.newRentCents),
                    date: date(notice.renewalEffectiveDate),
                  })}
                </div>
                {notice.replyDeadline ? (
                  <Badge variant="outline">{t("toAnswer.deadline", { date: date(notice.replyDeadline) })}</Badge>
                ) : (
                  <span className="text-muted-foreground">{t("toAnswer.notReceived")}</span>
                )}
              </div>
              <Link href={`/tenant/${leaseId}/notices/${notice.id}`} className={buttonVariants({ size: "sm" })}>
                {t("toAnswer.open")}
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
