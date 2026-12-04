"use client";

import { useTransition } from "react";

import { useFormatter, useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { type EntryNotice, TIME_ZONE } from "../schemas/showings.schema";
import { acknowledgeNoticeAction } from "../server/showings.actions";

function Notice({ notice }: { notice: EntryNotice }) {
  const t = useTranslations("showings.tenant");
  const format = useFormatter();
  const [pending, start] = useTransition();
  const cancelled = notice.state === "CANCELLED";
  return (
    <li className="grid gap-2 rounded-md border p-3 text-sm" data-testid="entry-notice">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{notice.reason}</span>
        <Badge variant="outline">{t(`type.${notice.type}`)}</Badge>
        {cancelled ? <Badge variant="secondary">{t("cancelled")}</Badge> : null}
      </div>
      <p>{t("who", { who: notice.who, present: notice.landlordPresent ? "yes" : "no" })}</p>
      <ul className="grid gap-0.5">
        {notice.windows.map((window) => (
          <li key={window.start} className="tabular-nums">
            {format.dateTime(new Date(window.start), { dateStyle: "full", timeStyle: "short", timeZone: TIME_ZONE })}
            {" – "}
            {format.dateTime(new Date(window.end), { timeStyle: "short", timeZone: TIME_ZONE })}
          </li>
        ))}
      </ul>
      {cancelled || notice.acknowledged ? null : (
        <div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => start(async () => void (await acknowledgeNoticeAction(notice.id)))}
          >
            {t("acknowledge")}
          </Button>
        </div>
      )}
      {notice.acknowledged && !cancelled ? (
        <span className="text-muted-foreground text-xs">{t("acknowledged")}</span>
      ) : null}
    </li>
  );
}

/** FR-MNT-04 "Visites prévues" on the tenant's lease: who will enter and when, with a one-tap "received". */
export function TenantEntryNotices({ notices }: { notices: EntryNotice[] }) {
  const t = useTranslations("showings.tenant");
  if (notices.length === 0) return null;
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2">
          {notices.map((notice) => (
            <Notice key={notice.id} notice={notice} />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
