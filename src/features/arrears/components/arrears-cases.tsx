"use client";

import { useId, useState, useTransition } from "react";

import { CircleCheck, MoreHorizontal, Scale } from "lucide-react";
import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { EmptyState } from "@/components/feedback/empty-state";
import { SuccessToast } from "@/components/feedback/success-toast";
import { RuleChip } from "@/components/legal/rule-chip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Day, Money, shiftDay, today } from "@/features/rent-payments/components/shared";
import { Link, useRouter } from "@/i18n/navigation";

import {
  type ArrearsCase,
  type ArrearsOutcome,
  type ArrearsSettings,
  PAUSE_DAYS,
  REMINDER_TONES,
} from "../schemas/arrears.schema";
import {
  pauseArrearsCaseAction,
  resumeArrearsCaseAction,
  updateArrearsThresholdAction,
} from "../server/arrears.actions";
import { ReminderTonePreview } from "./reminder-tone-preview";

const TONES: Record<ArrearsCase["state"], "default" | "secondary" | "outline" | "destructive"> = {
  OPEN: "default",
  PAUSED: "outline",
  PAYMENT_SIGNALLED: "secondary",
  PLAN: "secondary",
  ESCALATED: "destructive",
  RESOLVED: "outline",
};

function useProblem() {
  const t = useTranslations("payments.arrears.problems");
  return (outcome: ArrearsOutcome): string | undefined => {
    if (outcome.status === "done") return undefined;
    if (outcome.status === "invalid") return t(outcome.reason);
    return outcome.message ?? t("refused");
  };
}

function StateCell({ arrears }: { arrears: ArrearsCase }) {
  const t = useTranslations("payments.arrears.states");
  return (
    <div className="grid justify-items-start gap-1">
      <Badge variant={TONES[arrears.state]}>{t(arrears.state)}</Badge>
      {arrears.state === "PAUSED" ? (
        <span className="text-muted-foreground text-xs">
          {arrears.pausedUntil
            ? t.rich("pausedUntil", { day: () => <Day day={arrears.pausedUntil ?? ""} /> })
            : t("pausedOpenEnded")}
        </span>
      ) : null}
      {arrears.state === "PAYMENT_SIGNALLED" ? (
        <Link className="text-xs underline" href="/payments#payments-to-confirm">
          {t("signalledAction")}
        </Link>
      ) : null}
    </div>
  );
}

/**
 * FR-ARR-01: "Retards de loyer" on the payments page. Each morning the core opens a case for each lease with rent unpaid
 * past its due date above the threshold, and follows it with the payments. The landlord sees who owes what and for how
 * long, may pause a case (an arrangement made by phone, a known delay) and changes the threshold.
 */
export function ArrearsCases({ cases, settings }: { cases: ArrearsCase[]; settings: ArrearsSettings | null }) {
  const thresholdCents = settings?.thresholdCents ?? null;
  const t = useTranslations("payments.arrears");
  const problem = useProblem();
  const router = useRouter();
  const [pausing, setPausing] = useState<ArrearsCase>();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [pending, start] = useTransition();
  const late = cases.some((one) => one.overThreeWeeks);

  const resume = (arrears: ArrearsCase) =>
    start(async () => {
      const outcome = await resumeArrearsCaseAction(arrears.id);
      setError(problem(outcome));
      if (outcome.status === "done") {
        setDone(t("resumed", { unit: arrears.unitLabel }));
        router.refresh();
      }
    });

  return (
    <Card id="arrears">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {t("title")}
          <RuleChip rule="arrearsTermination" />
        </CardTitle>
        <CardDescription>{t("description")}</CardDescription>
        <CardAction>
          <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>
            {thresholdCents === null
              ? t("threshold.button")
              : t.rich("threshold.current", { amount: () => <Money cents={thresholdCents} /> })}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        {done ? <SuccessToast message={done} /> : null}
        {error ? (
          <Callout tone="danger" role="alert">
            {error}
          </Callout>
        ) : null}
        {cases.length === 0 ? (
          <EmptyState icon={CircleCheck} title={t("empty")} className="py-8" />
        ) : (
          <>
            <div className="hidden sm:block">
              <Table>
                <caption className="sr-only">{t("caption")}</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("columns.unit")}</TableHead>
                    <TableHead className="text-right">{t("columns.due")}</TableHead>
                    <TableHead>{t("columns.late")}</TableHead>
                    <TableHead>{t("columns.state")}</TableHead>
                    <TableHead>
                      <span className="sr-only">{t("columns.actions")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cases.map((arrears) => (
                    <TableRow key={arrears.id}>
                      <TableCell>
                        <Link className="font-medium underline" href={`/leases/${arrears.leaseId}`}>
                          {arrears.unitLabel}
                        </Link>
                        <div className="text-muted-foreground text-xs">{arrears.tenantNames.join(", ")}</div>
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        <Money cents={arrears.amountDue.amountCents} />
                        {arrears.amountDue.amountCents !== arrears.amountAtOpen.amountCents ? (
                          <div className="text-muted-foreground text-xs font-normal">
                            {t.rich("atOpen", { amount: () => <Money cents={arrears.amountAtOpen.amountCents} /> })}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{t("daysLate", { days: arrears.daysLate })}</div>
                        <div className="text-muted-foreground text-xs">
                          {t.rich("since", { day: () => <Day day={arrears.oldestDueOn} /> })}
                        </div>
                        {arrears.overThreeWeeks ? (
                          <Badge variant="destructive" className="mt-1">
                            <Scale aria-hidden />
                            {t("threeWeeks")}
                          </Badge>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <StateCell arrears={arrears} />
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end">
                          {arrears.state === "PAUSED" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={pending}
                              aria-label={t("resumeOne", { unit: arrears.unitLabel })}
                              onClick={() => resume(arrears)}
                            >
                              {t("resume")}
                            </Button>
                          ) : null}
                          {["OPEN", "PLAN", "ESCALATED", "RESOLVED"].includes(arrears.state) ? (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  aria-label={t("more", { unit: arrears.unitLabel })}
                                >
                                  <MoreHorizontal aria-hidden />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem asChild>
                                  <Link href={`/leases/${arrears.leaseId}`}>{t("openLease")}</Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link href={`/payments/arrears/${arrears.id}?kind=plan`}>{t("today.plan")}</Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link href={`/payments/arrears/${arrears.id}?kind=demand`}>{t("today.demand")}</Link>
                                </DropdownMenuItem>
                                {arrears.state === "OPEN" ? (
                                  <DropdownMenuItem onSelect={() => setPausing(arrears)}>{t("pause")}</DropdownMenuItem>
                                ) : null}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="grid gap-3 sm:hidden" aria-label={t("caption")}>
              {cases.map((arrears) => (
                <li key={arrears.id} className="grid gap-3 rounded-lg border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="grid gap-1">
                      <Link className="font-medium underline" href={`/leases/${arrears.leaseId}`}>
                        {arrears.unitLabel}
                      </Link>
                      <span className="text-muted-foreground text-sm">{arrears.tenantNames.join(", ")}</span>
                    </div>
                    <StateCell arrears={arrears} />
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-muted-foreground">{t("columns.due")}</dt>
                      <dd className="font-medium">
                        <Money cents={arrears.amountDue.amountCents} />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t("columns.late")}</dt>
                      <dd>{t("daysLate", { days: arrears.daysLate })}</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="sr-only">{t("columns.late")}</dt>
                      <dd className="text-muted-foreground text-xs">
                        {t.rich("since", { day: () => <Day day={arrears.oldestDueOn} /> })}
                      </dd>
                    </div>
                  </dl>
                  {arrears.amountDue.amountCents !== arrears.amountAtOpen.amountCents ? (
                    <p className="text-muted-foreground text-xs">
                      {t.rich("atOpen", { amount: () => <Money cents={arrears.amountAtOpen.amountCents} /> })}
                    </p>
                  ) : null}
                  {arrears.overThreeWeeks ? (
                    <Badge variant="destructive">
                      <Scale aria-hidden />
                      {t("threeWeeks")}
                    </Badge>
                  ) : null}
                  <div className="flex flex-wrap gap-2 border-t pt-2">
                    <Button asChild type="button" size="sm" variant="outline">
                      <Link href={`/leases/${arrears.leaseId}`}>{t("openLease")}</Link>
                    </Button>
                    {arrears.state === "OPEN" ? (
                      <Button type="button" size="sm" variant="outline" onClick={() => setPausing(arrears)}>
                        {t("pause")}
                      </Button>
                    ) : null}
                    {arrears.state === "PAUSED" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => resume(arrears)}
                      >
                        {t("resume")}
                      </Button>
                    ) : null}
                    {["OPEN", "PLAN", "ESCALATED", "RESOLVED"].includes(arrears.state) ? (
                      <>
                        <Button asChild type="button" size="sm" variant="ghost">
                          <Link href={`/payments/arrears/${arrears.id}?kind=plan`}>{t("today.plan")}</Link>
                        </Button>
                        <Button asChild type="button" size="sm" variant="ghost">
                          <Link href={`/payments/arrears/${arrears.id}?kind=demand`}>{t("today.demand")}</Link>
                        </Button>
                      </>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {late ? (
          <Callout tone="info" title={t("threeWeeks")}>
            {t("threeWeeksHelp")}
          </Callout>
        ) : null}
      </CardContent>
      <PauseDialog
        arrears={pausing}
        onClose={() => setPausing(undefined)}
        onDone={(text) => {
          setPausing(undefined);
          setError(undefined);
          setDone(text);
        }}
      />
      <ThresholdDialog
        open={editing}
        settings={settings}
        onClose={() => setEditing(false)}
        onDone={(text) => {
          setEditing(false);
          setDone(text);
        }}
      />
    </Card>
  );
}

export function PauseDialog({
  arrears,
  onClose,
  onDone,
}: {
  arrears: ArrearsCase | undefined;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const t = useTranslations("payments.arrears.pauseDialog");
  const problem = useProblem();
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const day = today();
  return (
    <Dialog
      open={arrears !== undefined}
      onOpenChange={(open) => {
        if (!open) {
          setError(undefined);
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form
          className="grid gap-4"
          action={(form) =>
            start(async () => {
              if (!arrears) return;
              const outcome = await pauseArrearsCaseAction(arrears.id, form);
              setError(problem(outcome));
              if (outcome.status === "done") {
                router.refresh();
                onDone(t("done", { unit: arrears.unitLabel }));
              }
            })
          }
        >
          <DialogHeader>
            <DialogTitle>{t("title", { unit: arrears?.unitLabel ?? "" })}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor={id}>{t("until")}</Label>
            <Input id={id} name="until" type="date" min={day} max={shiftDay(day, PAUSE_DAYS)} />
            <p className="text-muted-foreground text-xs">{t("untilHelp")}</p>
          </div>
          {error ? (
            <Callout tone="danger" role="alert">
              {error}
            </Callout>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button type="submit" pending={pending} aria-busy={pending}>
              {t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ThresholdDialog({
  open,
  settings,
  onClose,
  onDone,
}: {
  open: boolean;
  settings: ArrearsSettings | null;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const t = useTranslations("payments.arrears.threshold");
  const problem = useProblem();
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const [previewTone, setPreviewTone] = useState<(typeof REMINDER_TONES)[number] | "saved">("saved");
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setPreviewTone("saved");
          setError(undefined);
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form
          className="grid gap-4"
          action={(form) =>
            start(async () => {
              const outcome = await updateArrearsThresholdAction(form);
              setError(problem(outcome));
              if (outcome.status === "done") {
                router.refresh();
                onDone(t("done"));
              }
            })
          }
        >
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor={id}>{t("label")}</Label>
            <Input
              id={id}
              name="threshold"
              inputMode="decimal"
              required
              defaultValue={String((settings?.thresholdCents ?? 1000) / 100)}
            />
            <p className="text-muted-foreground text-xs">{t("help")}</p>
          </div>
          {settings?.reminderTone ? (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor={`${id}-tone`}>{t("reminderTone")}</Label>
                <NativeSelect
                  id={`${id}-tone`}
                  name="reminderTone"
                  defaultValue={settings.reminderTone}
                  onChange={(event) =>
                    setPreviewTone(REMINDER_TONES.find((tone) => tone === event.target.value) ?? "saved")
                  }
                >
                  {REMINDER_TONES.map((tone) => (
                    <NativeSelectOption key={tone} value={tone}>
                      {t(`tones.${tone}`)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <ReminderTonePreview tone={previewTone === "saved" ? settings.reminderTone : previewTone} />
              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium">{t("reminderSteps")}</legend>
                {([1, 5, 10] as const).map((day) => (
                  <Label key={day} className="min-h-8 gap-2">
                    <input type="checkbox" name={`remindOnDay${day}`} defaultChecked={settings[`remindOnDay${day}`]} />
                    {t("reminderDay", { day })}
                  </Label>
                ))}
              </fieldset>
              <div className="grid gap-1.5">
                <Label htmlFor={`${id}-personal-line`}>{t("personalLine")}</Label>
                <textarea
                  id={`${id}-personal-line`}
                  name="personalLine"
                  maxLength={300}
                  defaultValue={settings.personalLine ?? ""}
                  aria-describedby={`${id}-personal-line-help`}
                  className="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 min-h-20 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm"
                />
                <p id={`${id}-personal-line-help`} className="text-muted-foreground text-xs">
                  {t("personalLineHelp")}
                </p>
              </div>
            </>
          ) : null}
          {error ? (
            <Callout tone="danger" role="alert">
              {error}
            </Callout>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button type="submit" pending={pending} aria-busy={pending}>
              {t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
