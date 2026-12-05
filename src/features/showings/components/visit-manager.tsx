"use client";

import { useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SuccessToast } from "@/components/feedback/success-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

import { refusalMessage, type ShowingOutcome, showingProblem } from "../schemas/showings.schema";
import { cancelBookingAction } from "../server/showings.actions";

/** The page of the link in the confirmation email: add the visit to a calendar or cancel it, after a confirmation. */
export function VisitManager({ bookingId, token }: { bookingId: string; token: string }) {
  const t = useTranslations("showings.visit");
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<ShowingOutcome | null>(null);
  if (outcome && outcome.status === "done") {
    return <SuccessToast message={t("cancelled")} of={outcome} />;
  }
  const key = outcome ? showingProblem(outcome) : undefined;
  return (
    <div className="grid gap-3">
      {key ? (
        <Callout tone="danger" role="alert">
          {refusalMessage(outcome as ShowingOutcome) ?? t(`problems.${key}` as never)}
        </Callout>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <a href={`/api/bff/showings/calendar?booking=${bookingId}&token=${encodeURIComponent(token)}`} download>
            {t("calendar")}
          </a>
        </Button>
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          {t("cancel")}
        </Button>
      </div>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirm.title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("confirm.description")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("confirm.keep")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() => start(async () => setOutcome(await cancelBookingAction(bookingId, token)))}
            >
              {t("confirm.action")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
