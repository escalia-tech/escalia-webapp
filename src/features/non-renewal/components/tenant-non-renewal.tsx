"use client";

import { useState, useTransition } from "react";

import { CalendarX2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCalendarDate } from "@/lib/dates";

import { type NonRenewalOutcome, OUTSIDE_NOTICE_WINDOW, type TenantNonRenewal } from "../schemas/non-renewal.schema";
import { giveNonRenewalNoticeAction } from "../server/non-renewal.actions";

/**
 * FR-LEASE-06 BR-5, AC-5: "Ne pas renouveler mon bail", on the tenant's lease tab. Shows when the term ends and the
 * notice window; the notice is accepted at any time, and outside the window the tenant is warned before and after.
 */
export function TenantNonRenewalCard({ view }: { view: TenantNonRenewal }) {
  const t = useTranslations("leases.nonRenewal");
  const locale = useLocale();
  const [outcome, setOutcome] = useState<NonRenewalOutcome | undefined>(undefined);
  const [pending, start] = useTransition();
  const day = (value: string | null | undefined) => (value ? formatCalendarDate(value, locale) : "");
  if (!view.available) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarX2Icon aria-hidden className="size-4" />
            {t("title")}
          </CardTitle>
          <CardDescription>{t("indeterminate")}</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  const notice = view.notice;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarX2Icon aria-hidden className="size-4" />
          {t("title")}
        </CardTitle>
        <CardDescription>
          {t("window", { end: day(view.termEndsOn), from: day(view.windowStart), to: day(view.windowEnd) })}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {notice ? (
          <>
            <p data-testid="non-renewal-given">
              {t("given", { on: day(notice.receivedOn), end: day(notice.effectiveOn) })}
            </p>
            {notice.warning === OUTSIDE_NOTICE_WINDOW ? (
              <Callout tone="warning" role="status">
                {t("late")}
              </Callout>
            ) : null}
          </>
        ) : (
          <>
            {view.inWindowToday === false ? <Callout tone="warning">{t("lateBefore")}</Callout> : null}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="outline" className="justify-self-start">
                  {t("give")}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("confirm.title")}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t("confirm.description", { end: day(view.termEndsOn) })}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("confirm.cancel")}</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={pending}
                    onClick={() => start(async () => setOutcome(await giveNonRenewalNoticeAction(view.leaseId)))}
                  >
                    {t("confirm.action")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        )}
        {outcome && outcome.status !== "done" ? (
          <Callout tone="danger" role="alert">
            {outcome.status === "refused" && outcome.message ? outcome.message : t("refused")}
          </Callout>
        ) : null}
      </CardContent>
    </Card>
  );
}
