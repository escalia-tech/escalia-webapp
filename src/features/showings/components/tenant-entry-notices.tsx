"use client";

import { useId, useState, useTransition } from "react";

import { useFormatter, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { RightsLink } from "@/components/legal/rights-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

import { NOTE_MAX } from "../schemas/entries.schema";
import {
  type EntryNotice,
  refusalMessage,
  type ShowingOutcome,
  showingProblem,
  TIME_ZONE,
} from "../schemas/showings.schema";
import { agreeNoticeAction, proposeOtherTimeAction } from "../server/entries.actions";
import { acknowledgeNoticeAction } from "../server/showings.actions";

/** "Proposer un autre moment": a short message to the landlord in a dialog, so the tenant never leaves the lease. */
function OtherTime({ noticeId }: { noticeId: string }) {
  const t = useTranslations("showings");
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState<ShowingOutcome>();
  const key = problem ? showingProblem(problem) : undefined;
  return (
    <>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(true)}>
        {t("tenant.otherTime.action")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("tenant.otherTime.title")}</DialogTitle>
            <DialogDescription>{t("tenant.otherTime.description")}</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-3"
            action={(data) =>
              start(async () => {
                const outcome = await proposeOtherTimeAction(noticeId, data);
                setProblem(outcome);
                if (outcome.status === "done") setOpen(false);
              })
            }
          >
            {key ? (
              <Callout tone="danger" role="alert">
                {refusalMessage(problem as ShowingOutcome) ?? t(`problems.${key}` as never)}
              </Callout>
            ) : null}
            <div className="grid gap-1 text-sm">
              <label htmlFor={`${id}-message`}>{t("tenant.otherTime.label")}</label>
              <Textarea
                id={`${id}-message`}
                name="message"
                maxLength={NOTE_MAX}
                rows={4}
                required
                placeholder={t("tenant.otherTime.placeholder")}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {t("cancel")}
              </Button>
              <Button type="submit" pending={pending}>
                {t("tenant.otherTime.submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Notice({ notice }: { notice: EntryNotice }) {
  const t = useTranslations("showings.tenant");
  const format = useFormatter();
  const [pending, start] = useTransition();
  const cancelled = notice.state === "CANCELLED";
  const awaiting = notice.state === "AWAITING_AGREEMENT";
  return (
    <li
      id={`entry-notice-${notice.id}`}
      className="grid gap-2 rounded-md border p-3 text-sm"
      data-testid="entry-notice"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{notice.reason}</span>
        <Badge variant="outline">{t(`type.${notice.type}`)}</Badge>
        {cancelled ? <Badge variant="secondary">{t("cancelled")}</Badge> : null}
      </div>
      <p>
        {notice.type === "REPAIR"
          ? t("repairVisitor", { who: notice.who })
          : t("who", { who: notice.who, present: notice.landlordPresent ? "yes" : "no" })}
      </p>
      {notice.tenantPermissionApplied ? <Callout tone="info">{t("permissionApplied")}</Callout> : null}
      <ul className="grid gap-0.5">
        {notice.windows.map((window) => (
          <li key={window.start} className="tabular-nums">
            {format.dateTime(new Date(window.start), { dateStyle: "full", timeStyle: "short", timeZone: TIME_ZONE })}
            {" – "}
            {format.dateTime(new Date(window.end), { timeStyle: "short", timeZone: TIME_ZONE })}
          </li>
        ))}
      </ul>
      {awaiting ? <Callout tone="warning">{t("awaiting")}</Callout> : null}
      {notice.canAgree ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            disabled={pending}
            onClick={() => start(async () => void (await agreeNoticeAction(notice.id)))}
          >
            {t("agree")}
          </Button>
          <OtherTime noticeId={notice.id} />
        </div>
      ) : null}
      {notice.agreedAt && !cancelled ? <span className="text-muted-foreground text-xs">{t("agreed")}</span> : null}
      {cancelled || awaiting || notice.acknowledged ? null : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => start(async () => void (await acknowledgeNoticeAction(notice.id)))}
          >
            {t("acknowledge")}
          </Button>
          <OtherTime noticeId={notice.id} />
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
        <RightsLink article="tenant-access" />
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
