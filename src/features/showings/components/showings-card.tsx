"use client";

import { useId, useRef, useState, useTransition } from "react";

import { useFormatter, useTranslations } from "next-intl";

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
import { NativeSelect } from "@/components/ui/native-select";

import {
  CAPACITIES,
  drafts,
  INSTRUCTIONS_MAX,
  refusalMessage,
  type ShowingBoard,
  type ShowingBooking,
  type ShowingOutcome,
  type ShowingWindow,
  SLOT_MINUTES,
  showingProblem,
  started,
  TIME_ZONE,
} from "../schemas/showings.schema";
import {
  addWindowAction,
  cancelWindowAction,
  markAttendanceAction,
  publishWindowsAction,
} from "../server/showings.actions";

type OnOutcome = (outcome: ShowingOutcome) => void;

function AddWindow({
  listingId,
  open,
  onOpenChange,
  onOutcome,
}: {
  listingId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOutcome: OnOutcome;
}) {
  const t = useTranslations("showings");
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState<ShowingOutcome>();
  const key = problem ? showingProblem(problem) : undefined;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("add.title")}</DialogTitle>
          <DialogDescription>{t("add.description")}</DialogDescription>
        </DialogHeader>
        <form
          ref={formRef}
          className="grid gap-3"
          action={(data) =>
            start(async () => {
              const outcome = await addWindowAction(listingId, data);
              setProblem(outcome);
              if (outcome.status === "done") {
                onOutcome(outcome);
                formRef.current?.reset();
                onOpenChange(false);
              }
            })
          }
        >
          {key ? (
            <Callout tone="danger" role="alert">
              {refusalMessage(problem as ShowingOutcome) ?? t(`problems.${key}` as never)}
            </Callout>
          ) : null}
          <div className="grid gap-1 text-sm">
            <label htmlFor={`${id}-date`}>{t("add.date")}</label>
            <Input id={`${id}-date`} type="date" name="date" required />
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="grid gap-1">
              <label htmlFor={`${id}-start`}>{t("add.start")}</label>
              <Input id={`${id}-start`} type="time" name="startTime" defaultValue="10:00" required />
            </div>
            <div className="grid gap-1">
              <label htmlFor={`${id}-end`}>{t("add.end")}</label>
              <Input id={`${id}-end`} type="time" name="endTime" defaultValue="12:00" required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="grid gap-1">
              <label htmlFor={`${id}-slot`}>{t("add.slot")}</label>
              <NativeSelect id={`${id}-slot`} name="slotMinutes" defaultValue="20" className="w-full">
                {SLOT_MINUTES.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {t("minutes", { count: minutes })}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid gap-1">
              <label htmlFor={`${id}-capacity`}>{t("add.capacity")}</label>
              <NativeSelect id={`${id}-capacity`} name="capacity" defaultValue="1" className="w-full">
                {CAPACITIES.map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
          <p className="text-muted-foreground -mt-1 text-xs">{t("add.capacityHint")}</p>
          <div className="grid gap-1 text-sm">
            <label htmlFor={`${id}-instructions`}>{t("add.instructions")}</label>
            <Input
              id={`${id}-instructions`}
              name="instructions"
              maxLength={INSTRUCTIONS_MAX}
              placeholder={t("add.instructionsExample")}
            />
            <span className="text-muted-foreground text-xs">{t("add.instructionsHint")}</span>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" pending={pending}>
              {t("add.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Attendance({ booking, onOutcome }: { booking: ShowingBooking; onOutcome: OnOutcome }) {
  const t = useTranslations("showings");
  const [pending, start] = useTransition();
  const say = (attended: boolean) => start(async () => onOutcome(await markAttendanceAction(booking.id, attended)));
  return (
    <span className="flex gap-1">
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => say(true)}>
        {t("attendance.came")}
      </Button>
      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => say(false)}>
        {t("attendance.absent")}
      </Button>
    </span>
  );
}

function Bookings({ window, onOutcome }: { window: ShowingWindow; onOutcome: OnOutcome }) {
  const t = useTranslations("showings");
  const format = useFormatter();
  const [now] = useState(() => Date.now());
  const live = window.bookings.filter((one) => one.state !== "CANCELLED");
  if (live.length === 0) return <p className="text-muted-foreground text-xs">{t("noBookings")}</p>;
  return (
    <ul className="grid gap-1">
      {live.map((booking) => (
        <li key={booking.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>
            <span className="tabular-nums">
              {format.dateTime(new Date(booking.slotStart), { timeStyle: "short", timeZone: TIME_ZONE })}
            </span>{" "}
            {booking.visitorName} · {t("visitors", { count: booking.visitors })}
          </span>
          {booking.state === "BOOKED" && started(booking.slotStart, now) ? (
            <Attendance booking={booking} onOutcome={onOutcome} />
          ) : (
            <Badge variant="outline">{t(`booking.${booking.state}`)}</Badge>
          )}
        </li>
      ))}
    </ul>
  );
}

function WindowRow({
  window,
  occupied,
  onOutcome,
}: {
  window: ShowingWindow;
  occupied: boolean;
  onOutcome: OnOutcome;
}) {
  const t = useTranslations("showings");
  const format = useFormatter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const cancelled = window.state === "CANCELLED";
  return (
    <li className="grid gap-2 rounded-md border p-3" data-testid="showing-window">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid gap-0.5">
          <span className="font-medium">
            {format.dateTime(new Date(`${window.date}T12:00:00`), { dateStyle: "full" })}
          </span>
          <span className="text-muted-foreground text-sm tabular-nums">
            {window.startTime}–{window.endTime} · {t("minutes", { count: window.slotMinutes })} ·{" "}
            {t("perSlot", { count: window.capacity })}
          </span>
          {window.instructions ? <span className="text-muted-foreground text-xs">{window.instructions}</span> : null}
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={window.state === "PUBLISHED" ? "default" : "outline"}>{t(`window.${window.state}`)}</Badge>
          {cancelled ? null : (
            <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setConfirm(true)}>
              {t("cancelWindow.action")}
            </Button>
          )}
        </div>
      </div>
      {window.state !== "CANCELLED"
        ? window.warnings.map((warning) => (
            <Callout key={warning} tone="warning">
              {t(`warning.${warning}`)}
            </Callout>
          ))
        : null}
      {window.state === "PUBLISHED" ? <Bookings window={window} onOutcome={onOutcome} /> : null}
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("cancelWindow.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {window.state === "DRAFT"
                ? t("cancelWindow.draft")
                : t(occupied ? "cancelWindow.publishedOccupied" : "cancelWindow.published")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancelWindow.keep")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() => start(async () => onOutcome(await cancelWindowAction(window.id)))}
            >
              {t("cancelWindow.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

function Publish({ board, listingId, onOutcome }: { board: ShowingBoard; listingId: string; onOutcome: OnOutcome }) {
  const t = useTranslations("showings");
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const count = drafts(board);
  if (count === 0) return null;
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)} disabled={pending}>
        {t("publish.action", { count })}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("publish.title", { count })}</AlertDialogTitle>
            <AlertDialogDescription>{t(board.occupied ? "publish.occupied" : "publish.vacant")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() => start(async () => onOutcome(await publishWindowsAction(listingId)))}
            >
              {t(board.occupied ? "publish.confirmOccupied" : "publish.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/**
 * FR-APP-07 "Visites", a card of the listing: open windows in a short dialog, publish them after a confirmation that
 * says whether the tenants are told, follow who booked, cancel a window, and mark who came once the visit started.
 */
export function ShowingsCard({ listingId, board }: { listingId: string; board: ShowingBoard | undefined }) {
  const t = useTranslations("showings");
  const format = useFormatter();
  const [adding, setAdding] = useState(false);
  const [problem, setProblem] = useState<ShowingOutcome>();
  const key = problem ? showingProblem(problem) : undefined;
  const visible = board?.windows.filter((one) => one.state !== "CANCELLED") ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {board === undefined ? <Callout tone="warning">{t("unavailable")}</Callout> : null}
        {key ? (
          <Callout tone="danger" role="alert">
            {refusalMessage(problem as ShowingOutcome) ?? t(`problems.${key}` as never)}
          </Callout>
        ) : null}
        {board?.occupied ? <Callout tone="info">{t("occupied")}</Callout> : null}
        {board?.noticeSentAt ? (
          <p className="text-muted-foreground text-xs">
            {t("noticeSent", {
              date: format.dateTime(new Date(board.noticeSentAt), {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: TIME_ZONE,
              }),
            })}
          </p>
        ) : null}
        {board && visible.length === 0 ? <p className="text-muted-foreground text-sm">{t("empty")}</p> : null}
        {board && visible.length > 0 ? (
          <ul className="grid gap-2">
            {visible.map((window) => (
              <WindowRow key={window.id} window={window} occupied={board.occupied} onOutcome={setProblem} />
            ))}
          </ul>
        ) : null}
        {board ? (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setAdding(true)}>
              {t("add.action")}
            </Button>
            <Publish board={board} listingId={listingId} onOutcome={setProblem} />
          </div>
        ) : null}
        <AddWindow listingId={listingId} open={adding} onOpenChange={setAdding} onOutcome={setProblem} />
      </CardContent>
    </Card>
  );
}
