"use client";

import { useId, useState, useTransition } from "react";

import { Inbox } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { EmptyState } from "@/components/feedback/empty-state";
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
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

import {
  type ApplicationList,
  type ApplicationOutcome,
  type ApplicationSummary,
  applicationProblem,
  ordered,
  RETENTION_MAX,
  RETENTION_MIN,
  refusalMessage,
} from "../schemas/applications.schema";
import { declineRemainingAction, saveRetentionDaysAction } from "../server/applications.actions";
import { ApplicationDetailView } from "./application-detail";

function Row({ item, onOpen }: { item: ApplicationSummary; onOpen: () => void }) {
  const t = useTranslations("applications.landlord");
  const states = useTranslations("applications.file.status.states");
  const kinds = useTranslations("applications.file.proof.kinds");
  const format = useFormatter();
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm">
      <div className="grid gap-0.5">
        <span className="font-medium">{item.name}</span>
        <span className="text-muted-foreground text-xs">
          {[
            item.moveInDate
              ? t("moveIn", { date: format.dateTime(new Date(item.moveInDate), { dateStyle: "medium" }) })
              : null,
            item.adultsCount ? t("adults", { count: item.adultsCount }) : null,
            item.proofKinds.map((kind) => kinds(kind)).join(", "),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={item.state === "SUBMITTED" ? "default" : "secondary"}>{states(item.state)}</Badge>
        <Button type="button" size="sm" variant="outline" onClick={onOpen}>
          {t("view")}
        </Button>
      </div>
    </li>
  );
}

function Settings({ days, onOutcome }: { days: number; onOutcome: (outcome: ApplicationOutcome) => void }) {
  const t = useTranslations("applications.landlord");
  const problems = useTranslations("applications.problems");
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState<ApplicationOutcome | undefined>(undefined);
  const key = problem ? applicationProblem(problem) : undefined;
  return (
    <>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(true)}>
        {t("settings")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("settingsTitle")}</DialogTitle>
            <DialogDescription>{t("settingsDescription")}</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-3"
            action={(data) =>
              start(async () => {
                const outcome = await saveRetentionDaysAction(data);
                setProblem(outcome);
                if (outcome.status === "done") {
                  onOutcome(outcome);
                  setOpen(false);
                }
              })
            }
          >
            {key ? (
              <Callout tone="danger" role="alert">
                {refusalMessage(problem as ApplicationOutcome) ?? problems(key as never)}
              </Callout>
            ) : null}
            <div className="grid gap-1 text-sm">
              <label htmlFor={`${id}-days`}>{t("days")}</label>
              <Input
                id={`${id}-days`}
                name="retentionDays"
                type="number"
                min={RETENTION_MIN}
                max={RETENTION_MAX}
                defaultValue={days}
                required
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {t("saveSettings")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The landlord compares the applications of a listing, then opens one in a side panel to decide (FR-APP-02). */
export function ApplicationsCard({ list }: { list: ApplicationList }) {
  const t = useTranslations("applications.landlord");
  const problems = useTranslations("applications.problems");
  const common = useTranslations("common.actions");
  const format = useFormatter();
  const [opened, setOpened] = useState<string | undefined>(undefined);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const [outcome, setOutcome] = useState<ApplicationOutcome | undefined>(undefined);
  const items = ordered(list.items);
  const key = outcome ? applicationProblem(outcome) : undefined;
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="grid gap-1">
            <CardTitle className="flex items-center gap-2">
              {t("title")}
              {list.openCount > 0 ? <Badge>{t("open", { count: list.openCount })}</Badge> : null}
            </CardTitle>
            <CardDescription>{t("description")}</CardDescription>
          </div>
          <Settings days={list.retentionDays} onOutcome={setOutcome} />
        </div>
      </CardHeader>
      <CardContent className="grid gap-3">
        {key ? (
          <Callout tone="danger" role="alert">
            {refusalMessage(outcome as ApplicationOutcome) ?? problems(key as never)}
          </Callout>
        ) : null}
        {list.anonymizationOn ? (
          <p className="text-muted-foreground text-xs">
            {t("anonymizationOn", { date: format.dateTime(new Date(list.anonymizationOn), { dateStyle: "long" }) })}
          </p>
        ) : null}
        {items.length === 0 ? (
          <EmptyState icon={Inbox} title={t("empty")} />
        ) : (
          <ul className="grid gap-2">
            {items.map((item) => (
              <Row key={item.id} item={item} onOpen={() => setOpened(item.id)} />
            ))}
          </ul>
        )}
        {list.rented && list.openCount > 0 ? (
          <div>
            <Button type="button" variant="outline" onClick={() => setConfirm(true)}>
              {t("declineRest")}
            </Button>
          </div>
        ) : null}
      </CardContent>
      <Sheet
        open={opened !== undefined}
        onOpenChange={(open) => {
          if (!open) setOpened(undefined);
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{list.listingTitle}</SheetTitle>
            <SheetDescription>{t("description")}</SheetDescription>
          </SheetHeader>
          {opened ? <ApplicationDetailView key={opened} applicationId={opened} /> : null}
        </SheetContent>
      </Sheet>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("declineRestTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("declineRestDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{common("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setOutcome(await declineRemainingAction(list.listingId));
                  setConfirm(false);
                })
              }
            >
              {t("declineRestConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
