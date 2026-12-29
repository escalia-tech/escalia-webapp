import { getFormatter, getTranslations } from "next-intl/server";

import { RightsLink } from "@/components/legal/rights-link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TIME_ZONE } from "@/lib/format";

import type { TenantNotice } from "../schemas/notices.schema";

/** FR-COM-03 "Avis de l'immeuble" on the tenant's lease: what the landlord told the building, newest first. */
export async function TenantNotices({ notices }: { notices: TenantNotice[] }) {
  const [t, format] = await Promise.all([getTranslations("notices"), getFormatter()]);
  if (notices.length === 0) return null;
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("tenantDescription")}</CardDescription>
        <RightsLink article="tenant-rent-increase" />
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2">
          {notices.map((notice) => (
            <li key={notice.id} className="grid gap-2 rounded-md border p-3 text-sm" data-testid="tenant-notice">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{notice.title}</span>
                <Badge variant="outline">{t(`types.${notice.type}`)}</Badge>
                {notice.urgent ? <Badge variant="destructive">{t("urgent")}</Badge> : null}
                {notice.cancelled ? <Badge variant="secondary">{t("status.CANCELLED")}</Badge> : null}
              </div>
              <p className="whitespace-pre-wrap">{notice.body}</p>
              {notice.instructions ? <p className="text-muted-foreground">{notice.instructions}</p> : null}
              {notice.entryNoticeId ? (
                <a className="text-primary underline underline-offset-4" href={`#entry-notice-${notice.entryNoticeId}`}>
                  {t("entryNoticeLink")}
                </a>
              ) : null}
              {notice.periodStart ? (
                <span className="text-muted-foreground text-xs">
                  {format.dateTime(new Date(notice.periodStart), {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: TIME_ZONE,
                  })}
                  {notice.periodEnd
                    ? ` – ${format.dateTime(new Date(notice.periodEnd), { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE })}`
                    : ""}
                </span>
              ) : null}
              {notice.corrections.map((one) => (
                <p key={one.id} className="bg-muted rounded-md p-2 text-xs">
                  <span className="font-medium">{t("correction")}</span> {one.title}. {one.body}
                </p>
              ))}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
