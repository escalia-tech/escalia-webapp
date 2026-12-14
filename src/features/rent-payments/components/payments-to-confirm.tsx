"use client";

import { useId, useState, useTransition } from "react";

import { CircleCheck, Link2, MoreHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { EmptyState } from "@/components/feedback/empty-state";
import { SelfHelpBlocked } from "@/components/feedback/self-help-blocked";
import { SuccessToast } from "@/components/feedback/success-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Link, useRouter } from "@/i18n/navigation";

import { NOTE_MAX, type Outcome, type PaymentSignal, REJECTION_REASONS } from "../schemas/rent-payments.schema";
import {
  confirmDifferentAction,
  confirmSignalsAction,
  decidedSignalsAction,
  linkSignalAction,
  rejectSignalAction,
} from "../server/rent-payments.actions";
import { Day, Money, newKey, StateBadge, shiftDay, today, useProblem } from "./shared";

const OVERDUE_DAYS = 30;

type Mode =
  | { kind: "confirm"; ids: string[] }
  | { kind: "different"; signal: PaymentSignal }
  | { kind: "reject"; signal: PaymentSignal };

type History =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "failed" }
  | { state: "ready"; signals: PaymentSignal[] };

/**
 * FR-TEN-02 BR-6: "Paiements à confirmer". Each row says what the tenant reported; the landlord checks the bank and
 * confirms (alone or in bulk), confirms another amount, or rejects with a reason. Nothing is posted until then. When
 * the payment is already recorded (BR-10), "Lier" closes the report without posting it twice. "Historique" shows the
 * decisions already taken, read only when opened.
 */
export function PaymentsToConfirm({
  signals,
  depositEmailSet,
}: {
  signals: PaymentSignal[];
  depositEmailSet: boolean | null;
}) {
  const t = useTranslations("payments.toConfirm");
  const tMethod = useTranslations("payments.signal.methods");
  const [selected, setSelected] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>();
  const [done, setDone] = useState<string>();
  const [view, setView] = useState<"pending" | "decided">("pending");
  const [history, setHistory] = useState<History>({ state: "idle" });
  const [linking, startLink] = useTransition();
  const problem = useProblem();
  const router = useRouter();
  const show = (next: string) => {
    if (next !== "pending" && next !== "decided") return;
    setView(next);
    if (next === "decided" && history.state !== "loading") {
      setHistory({ state: "loading" });
      void decidedSignalsAction().then((signals) =>
        setHistory(signals ? { state: "ready", signals } : { state: "failed" }),
      );
    }
  };
  const [linkError, setLinkError] = useState<string>();
  const link = (signal: PaymentSignal, entryId: string) =>
    startLink(async () => {
      const outcome = await linkSignalAction(signal.id, entryId);
      if (outcome.status === "done") {
        setLinkError(undefined);
        setSelected((current) => current.filter((one) => one !== signal.id));
        setDone(t("linked"));
        router.refresh();
      } else {
        setDone(undefined);
        setLinkError(problem(outcome));
      }
    });
  const live = selected.filter((id) => signals.some((signal) => signal.id === id));
  const all = signals.length > 0 && live.length === signals.length;
  const toggle = (id: string, on: boolean) =>
    setSelected((current) => (on ? [...current, id] : current.filter((one) => one !== id)));
  return (
    <Card aria-labelledby="payments-to-confirm">
      <CardHeader>
        <CardTitle id="payments-to-confirm" className="flex items-center gap-2">
          {t("title")}
          {signals.length > 0 ? <Badge>{signals.length}</Badge> : null}
        </CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-label={t("viewsLabel")}
          value={view}
          onValueChange={show}
          className="justify-self-start"
        >
          <ToggleGroupItem value="pending">{t("views.pending")}</ToggleGroupItem>
          <ToggleGroupItem value="decided">{t("views.decided")}</ToggleGroupItem>
        </ToggleGroup>
        {linkError ? <Callout tone="danger">{linkError}</Callout> : null}
        {done ? <SuccessToast message={done} /> : null}
        {depositEmailSet === false ? (
          <Callout tone="info">
            {t("noDepositEmail")}{" "}
            <Link className="underline" href="/settings/organization">
              {t("setDepositEmail")}
            </Link>
          </Callout>
        ) : null}
        {view === "decided" ? <DecidedSignals history={history} /> : null}
        {view === "pending" && signals.length === 0 ? (
          <EmptyState icon={CircleCheck} title={t("empty")} className="py-8" />
        ) : null}
        {view === "pending" && signals.length > 0 ? (
          <>
            {live.length > 0 ? (
              <div className="bg-muted flex flex-wrap items-center justify-between gap-2 rounded-md p-2 text-sm">
                <span>{t("selected", { count: live.length })}</span>
                <Button type="button" size="sm" onClick={() => setMode({ kind: "confirm", ids: live })}>
                  {t("confirmSelection")}
                </Button>
              </div>
            ) : null}
            <Table>
              <caption className="sr-only">{t("caption")}</caption>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8">
                    <Checkbox
                      aria-label={t("selectAll")}
                      checked={all}
                      onCheckedChange={(on) => setSelected(on === true ? signals.map((signal) => signal.id) : [])}
                    />
                  </TableHead>
                  <TableHead>{t("columns.tenant")}</TableHead>
                  <TableHead className="text-right">{t("columns.amount")}</TableHead>
                  <TableHead>{t("columns.sent")}</TableHead>
                  <TableHead>{t("columns.details")}</TableHead>
                  <TableHead>{t("columns.waiting")}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t("columns.actions")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {signals.map((signal) => (
                  <TableRow key={signal.id} data-state={live.includes(signal.id) ? "selected" : undefined}>
                    <TableCell>
                      <Checkbox
                        aria-label={t("select", { tenant: signal.tenantName })}
                        checked={live.includes(signal.id)}
                        onCheckedChange={(on) => toggle(signal.id, on === true)}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{signal.tenantName}</div>
                      <div className="text-muted-foreground text-xs">{signal.unitLabel}</div>
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      <Money cents={signal.amount.amountCents} />
                      {signal.matchingPayment ? (
                        <div className="text-muted-foreground text-xs font-normal">
                          {t.rich("matching", {
                            amount: () => <Money cents={signal.matchingPayment?.amount.amountCents ?? 0} />,
                            day: () => <Day day={signal.matchingPayment?.effectiveOn ?? ""} />,
                          })}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Day day={signal.sentOn} />
                      <div className="text-muted-foreground text-xs">
                        {tMethod(signal.method)}
                        {signal.interacConfirmation ? ` · ${signal.interacConfirmation}` : ""}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-56 text-xs">
                      {signal.designatedLabel ? <div>{t("for", { charge: signal.designatedLabel })}</div> : null}
                      {signal.note ? <div className="text-muted-foreground line-clamp-2">{signal.note}</div> : null}
                    </TableCell>
                    <TableCell>
                      {signal.ageDays > OVERDUE_DAYS ? (
                        <Badge variant="destructive">{t("waitingFor", { days: signal.ageDays })}</Badge>
                      ) : (
                        <span className="text-sm">{t("age", { days: signal.ageDays })}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {signal.matchingPayment ? (
                          <Button
                            type="button"
                            size="sm"
                            disabled={linking}
                            aria-busy={linking}
                            title={t("linkHelp")}
                            onClick={() => link(signal, signal.matchingPayment?.entryId ?? "")}
                            aria-label={t("linkOne", { tenant: signal.tenantName })}
                          >
                            <Link2 data-icon="inline-start" aria-hidden />
                            {t("link")}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setMode({ kind: "confirm", ids: [signal.id] })}
                            aria-label={t("confirmOne", { tenant: signal.tenantName })}
                          >
                            {t("confirm")}
                          </Button>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-label={t("more", { tenant: signal.tenantName })}
                            >
                              <MoreHorizontal aria-hidden />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {signal.matchingPayment ? (
                              <DropdownMenuItem onSelect={() => setMode({ kind: "confirm", ids: [signal.id] })}>
                                {t("confirm")}
                              </DropdownMenuItem>
                            ) : null}
                            <DropdownMenuItem onSelect={() => setMode({ kind: "different", signal })}>
                              {t("different")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant="destructive"
                              onSelect={() => setMode({ kind: "reject", signal })}
                            >
                              {t("reject")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        ) : null}
      </CardContent>
      <DecisionDialog
        mode={mode}
        signals={signals}
        onClose={() => setMode(undefined)}
        onDone={(text) => {
          setMode(undefined);
          setSelected([]);
          setDone(text);
        }}
      />
    </Card>
  );
}

/** The decisions already taken, newest first: what the tenant said, and what the landlord decided and when. */
function DecidedSignals({ history }: { history: History }) {
  const t = useTranslations("payments.toConfirm");
  const tReason = useTranslations("payments.signal.reasons");
  if (history.state === "loading" || history.state === "idle") {
    return (
      <p className="text-muted-foreground text-sm" role="status">
        {t("historyLoading")}
      </p>
    );
  }
  if (history.state === "failed") return <Callout tone="warning">{t("historyUnavailable")}</Callout>;
  if (history.signals.length === 0) return <p className="text-muted-foreground text-sm">{t("historyEmpty")}</p>;
  return (
    <>
      <Table>
        <caption className="sr-only">{t("historyCaption")}</caption>
        <TableHeader>
          <TableRow>
            <TableHead>{t("columns.tenant")}</TableHead>
            <TableHead className="text-right">{t("columns.amount")}</TableHead>
            <TableHead>{t("columns.sent")}</TableHead>
            <TableHead>{t("columns.decision")}</TableHead>
            <TableHead>{t("decidedOn")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {history.signals.map((signal) => (
            <TableRow key={signal.id}>
              <TableCell>
                <div className="font-medium">{signal.tenantName}</div>
                <div className="text-muted-foreground text-xs">{signal.unitLabel}</div>
              </TableCell>
              <TableCell className="text-right">
                <Money cents={signal.amount.amountCents} />
              </TableCell>
              <TableCell>
                <Day day={signal.sentOn} />
              </TableCell>
              <TableCell className="text-xs">
                <StateBadge state={signal.state} />
                {signal.confirmedAmount && signal.state === "CONFIRMED_DIFFERENT" ? (
                  <div className="mt-1">
                    {t.rich("receivedAmount", {
                      amount: () => <Money cents={signal.confirmedAmount?.amountCents ?? 0} />,
                    })}
                  </div>
                ) : null}
                {signal.rejectionReason ? <div className="mt-1">{tReason(signal.rejectionReason)}</div> : null}
                {signal.rejectionText ? (
                  <div className="text-muted-foreground line-clamp-2">{signal.rejectionText}</div>
                ) : null}
              </TableCell>
              <TableCell>{signal.decidedAt ? <Day day={signal.decidedAt.slice(0, 10)} /> : null}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="text-muted-foreground text-xs">{t("historyHelp")}</p>
    </>
  );
}

function DecisionDialog({
  mode,
  signals,
  onClose,
  onDone,
}: {
  mode: Mode | undefined;
  signals: PaymentSignal[];
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const t = useTranslations("payments.toConfirm.dialog");
  const tReason = useTranslations("payments.signal.reasons");
  const problem = useProblem();
  const router = useRouter();
  const ids = { received: useId(), amount: useId(), note: useId(), reason: useId(), text: useId() };
  const [key, setKey] = useState(newKey);
  const [error, setError] = useState<string>();
  const [blocked, setBlocked] = useState(false);
  const [reason, setReason] = useState<string>("NOT_RECEIVED");
  const [pending, start] = useTransition();
  const day = today();
  const chosen = mode?.kind === "confirm" ? signals.filter((signal) => mode.ids.includes(signal.id)) : [];
  const earliest = chosen.map((signal) => signal.sentOn).sort()[0];
  const total = chosen.reduce((sum, signal) => sum + signal.amount.amountCents, 0);
  const finish = (outcome: Outcome, text: string) => {
    if (outcome.status === "done") {
      setKey(newKey());
      setError(undefined);
      setBlocked(false);
      router.refresh();
      onDone(text);
    } else {
      setBlocked(outcome.status === "refused" && outcome.selfHelp === true);
      setError(problem(outcome));
    }
  };
  const close = (open: boolean) => {
    if (!open) {
      setError(undefined);
      setBlocked(false);
      onClose();
    }
  };
  return (
    <Dialog open={mode !== undefined} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        {mode?.kind === "confirm" ? (
          <form
            className="grid gap-4"
            action={(form) =>
              start(async () => {
                for (const id of mode.ids) form.append("signalId", id);
                finish(await confirmSignalsAction(key, form), t("confirmed", { count: mode.ids.length }));
              })
            }
          >
            <DialogHeader>
              <DialogTitle>{t("confirmTitle", { count: mode.ids.length })}</DialogTitle>
              <DialogDescription>
                {t.rich("confirmDescription", { count: mode.ids.length, total: () => <Money cents={total} /> })}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor={ids.received}>{t("receivedOn")}</Label>
              <Input
                id={ids.received}
                name="receivedOn"
                type="date"
                required
                defaultValue={day}
                max={day}
                min={earliest ? shiftDay(earliest, -1) : undefined}
              />
            </div>
            <Problem error={error} blocked={blocked} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => close(false)}>
                {t("cancel")}
              </Button>
              <Button type="submit" pending={pending} aria-busy={pending}>
                {t("confirmSubmit")}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
        {mode?.kind === "different" ? (
          <form
            className="grid gap-4"
            action={(form) =>
              start(async () =>
                finish(await confirmDifferentAction(mode.signal.id, key, form), t("confirmed", { count: 1 })),
              )
            }
          >
            <DialogHeader>
              <DialogTitle>{t("differentTitle")}</DialogTitle>
              <DialogDescription>
                {t.rich("differentDescription", {
                  tenant: mode.signal.tenantName,
                  amount: () => <Money cents={mode.signal.amount.amountCents} />,
                })}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor={ids.amount}>{t("amountReceived")}</Label>
                <Input id={ids.amount} name="amount" inputMode="decimal" required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={ids.received}>{t("receivedOn")}</Label>
                <Input
                  id={ids.received}
                  name="receivedOn"
                  type="date"
                  required
                  defaultValue={day}
                  max={day}
                  min={shiftDay(mode.signal.sentOn, -1)}
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor={ids.note}>{t("differentNote")}</Label>
              <Textarea id={ids.note} name="note" required maxLength={NOTE_MAX} rows={2} />
              <p className="text-muted-foreground text-xs">{t("differentHelp")}</p>
            </div>
            <Problem error={error} blocked={blocked} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => close(false)}>
                {t("cancel")}
              </Button>
              <Button type="submit" pending={pending} aria-busy={pending}>
                {t("differentSubmit")}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
        {mode?.kind === "reject" ? (
          <form
            className="grid gap-4"
            action={(form) => start(async () => finish(await rejectSignalAction(mode.signal.id, form), t("rejected")))}
          >
            <DialogHeader>
              <DialogTitle>{t("rejectTitle")}</DialogTitle>
              <DialogDescription>{t("rejectDescription", { tenant: mode.signal.tenantName })}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor={ids.reason}>{t("reason")}</Label>
              <NativeSelect
                id={ids.reason}
                name="reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              >
                {REJECTION_REASONS.map((one) => (
                  <option key={one} value={one}>
                    {tReason(one)}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid gap-2">
              <Label htmlFor={ids.text}>{reason === "OTHER" ? t("textRequired") : t("text")}</Label>
              <Textarea id={ids.text} name="text" required={reason === "OTHER"} maxLength={NOTE_MAX} rows={2} />
            </div>
            <Problem error={error} blocked={blocked} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => close(false)}>
                {t("cancel")}
              </Button>
              <Button type="submit" variant="destructive" pending={pending} aria-busy={pending}>
                {t("rejectSubmit")}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** A refusal of the dialog: the explanation and what to do instead for a forbidden action (FR-ARR-06), or the words. */
function Problem({ error, blocked }: { error: string | undefined; blocked: boolean }) {
  if (blocked) return <SelfHelpBlocked />;
  return error ? <Callout tone="danger">{error}</Callout> : null;
}
