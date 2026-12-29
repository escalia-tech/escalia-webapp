"use client";

import { useId, useState, useTransition } from "react";

import { ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SuccessToast } from "@/components/feedback/success-toast";
import { RightsLink } from "@/components/legal/rights-link";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { TenantPaymentMethodRow } from "@/features/payment-methods/components/tenant-payment-method";
import type { TenantPaymentMethod } from "@/features/payment-methods/schemas/payment-methods.schema";
import { formatMoney } from "@/lib/format";

import { NOTE_MAX, type Outcome, type TenantRent, type Warning } from "../schemas/rent-payments.schema";
import { cancelSignalAction, signalPaymentAction } from "../server/rent-payments.actions";
import { CopyValue, Day, Money, newKey, StateBadge, shiftDay, today, useProblem } from "./shared";

const VISIBLE_SIGNALS = 5;

/**
 * FR-TEN-02: the tenant's "Loyer" card. The balance first, what waits for the landlord's confirmation beside it,
 * and the two things a tenant comes here to do: see how to pay, and say "J'ai payé".
 */
export function TenantRentCard({ rent, method }: { rent: TenantRent; method?: TenantPaymentMethod | null }) {
  const t = useTranslations("payments.rent");
  const [howOpen, setHowOpen] = useState(false);
  const [signalOpen, setSignalOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const pending = rent.pending.amountCents;
  const signals = rent.signals.slice(0, VISIBLE_SIGNALS);
  return (
    <Card aria-labelledby="tenant-rent-title">
      <CardHeader>
        <CardTitle id="tenant-rent-title">{t("title")}</CardTitle>
        <CardDescription>
          {rent.nextRent
            ? t.rich("next", {
                amount: () => <Money cents={rent.nextRent?.amount.amountCents ?? 0} />,
                date: () => <Day day={rent.nextRent?.dueOn ?? ""} />,
              })
            : t("description")}
        </CardDescription>
        <RightsLink article="tenant-rent" />
        <CardAction className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setHowOpen(true)}>
            {t("howToPay.open")}
          </Button>
          <Button type="button" onClick={() => setSignalOpen(true)}>
            {t("signal.open")}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        {sent ? <SuccessToast message={t("signal.sent")} /> : null}
        {rent.balanceStatus === "UNAVAILABLE" ? <Callout tone="info">{t("balanceUnavailable")}</Callout> : null}
        {rent.overdue && rent.overdue.amountCents > 0 ? (
          <Callout tone="warning">
            {t.rich("overdue", { amount: () => <Money cents={rent.overdue?.amountCents ?? 0} /> })}
          </Callout>
        ) : null}
        <dl className="grid gap-4 sm:grid-cols-3">
          <div className="grid gap-1">
            {/* A balance below zero is money the tenant has paid ahead: shown as a credit, never as "-1 437,10 $" due. */}
            <dt className="text-muted-foreground text-sm">
              {rent.balance && rent.balance.amountCents < 0 ? t("credit") : t("balance")}
            </dt>
            <dd className="text-2xl font-semibold">
              {rent.balance ? <Money cents={Math.abs(rent.balance.amountCents)} /> : t("unavailable")}
            </dd>
          </div>
          {rent.share ? (
            <div className="grid gap-1">
              <dt className="text-muted-foreground text-sm">{t("share")}</dt>
              <dd className="text-lg font-medium">
                <Money cents={rent.share.amountCents} />
              </dd>
            </div>
          ) : null}
          {pending > 0 ? (
            <div className="grid gap-1">
              <dt className="text-muted-foreground text-sm">{t("pending")}</dt>
              <dd className="text-lg font-medium">
                <Money cents={pending} />
                <span className="text-muted-foreground block text-sm font-normal">
                  {rent.balanceAfterConfirmation
                    ? t.rich("after", {
                        amount: () => <Money cents={rent.balanceAfterConfirmation?.amountCents ?? 0} />,
                      })
                    : t("afterUnavailable")}
                </span>
              </dd>
            </div>
          ) : null}
        </dl>
        {method ? <TenantPaymentMethodRow leaseId={rent.leaseId} view={method} /> : null}
        {signals.length > 0 ? <SignalList rent={rent} signals={signals} /> : null}
      </CardContent>
      <HowToPay
        rent={rent}
        open={howOpen}
        onOpenChange={setHowOpen}
        onPaid={() => {
          setHowOpen(false);
          setSignalOpen(true);
        }}
      />
      <SignalDialog
        rent={rent}
        open={signalOpen}
        onOpenChange={setSignalOpen}
        onSent={() => {
          setSignalOpen(false);
          setSent(true);
        }}
      />
    </Card>
  );
}

function SignalList({ rent, signals }: { rent: TenantRent; signals: TenantRent["signals"] }) {
  const t = useTranslations("payments.rent");
  const tMethod = useTranslations("payments.signal.methods");
  const tReason = useTranslations("payments.signal.reasons");
  return (
    <section aria-labelledby="tenant-signals" className="grid gap-2">
      <h3 id="tenant-signals" className="text-sm font-semibold">
        {t("signals")}
      </h3>
      <ul className="divide-y rounded-md border">
        {signals.map((signal) => (
          <li key={signal.id} className="flex flex-wrap items-start justify-between gap-3 p-3 text-sm">
            <div className="grid gap-0.5">
              <span className="font-medium">
                <Money cents={signal.amount.amountCents} /> · <Day day={signal.sentOn} /> · {tMethod(signal.method)}
              </span>
              {signal.state === "CONFIRMED_DIFFERENT" && signal.confirmedAmount ? (
                <span className="text-muted-foreground">
                  {t.rich("receivedDifferent", {
                    amount: () => <Money cents={signal.confirmedAmount?.amountCents ?? 0} />,
                  })}
                </span>
              ) : null}
              {signal.state === "REJECTED" && signal.rejectionReason ? (
                <span className="text-danger-foreground">
                  {tReason(signal.rejectionReason)}
                  {signal.rejectionText ? ` : ${signal.rejectionText}` : ""}
                </span>
              ) : null}
              {signal.state === "PENDING" ? <span className="text-muted-foreground">{t("waiting")}</span> : null}
            </div>
            <div className="flex items-center gap-2">
              <StateBadge state={signal.state} />
              {signal.state === "PENDING" ? <CancelSignal leaseId={rent.leaseId} signalId={signal.id} /> : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CancelSignal({ leaseId, signalId }: { leaseId: string; signalId: string }) {
  const t = useTranslations("payments.rent.cancel");
  const problem = useProblem();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const reason = useId();
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button type="button" size="sm" variant="ghost">
          {t("open")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form
          className="grid gap-4"
          action={(form) =>
            start(async () => {
              const outcome = await cancelSignalAction(leaseId, signalId, form);
              setError(problem(outcome));
              if (outcome.status === "done") setOpen(false);
            })
          }
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t("title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("description")}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-2">
            <Label htmlFor={reason}>{t("reason")}</Label>
            <Input id={reason} name="reason" maxLength={NOTE_MAX} />
          </div>
          {error ? <Callout tone="danger">{error}</Callout> : null}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">{t("keep")}</AlertDialogCancel>
            <Button type="submit" variant="destructive" pending={pending} aria-busy={pending}>
              {t("confirm")}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** BR-3: "Comment payer", with the values to copy into the bank app. */
function HowToPay({
  rent,
  open,
  onOpenChange,
  onPaid,
}: {
  rent: TenantRent;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPaid: () => void;
}) {
  const t = useTranslations("payments.rent.howToPay");
  const tMethod = useTranslations("payments.signal.methods");
  const locale = useLocale();
  const how = rent.instructions;
  const method = how.defaultMethod;
  const interac = method === "INTERAC";
  const suggestedCents = rent.suggestedAmount?.amountCents;
  const amount = suggestedCents === undefined ? undefined : formatMoney(suggestedCents, locale);
  const others = how.methods.filter((one) => one !== method);
  const own = how.methodTexts?.find((one) => one.method === method);
  const words = (locale.startsWith("en") ? own?.textEn || own?.textFr : own?.textFr || own?.textEn) ?? undefined;
  const name = method === "OTHER" && how.otherMethodLabel ? how.otherMethodLabel : tMethod(method);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-sm:top-auto max-sm:bottom-0 max-sm:max-h-[90dvh] max-sm:max-w-full max-sm:translate-y-0 max-sm:overflow-y-auto max-sm:rounded-b-none max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{interac ? t("titleInterac") : t("titleMethod", { method: name })}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {interac && how.depositEmail ? (
            <>
              <ol className="text-muted-foreground list-decimal space-y-1 pl-5 text-sm">
                <li>{t("steps.open")}</li>
                <li>{t("steps.send")}</li>
                <li>{t("steps.message")}</li>
              </ol>
              <CopyValue label={t("address")} value={how.depositEmail} copyLabel={t("copyAddress")} />
              {how.paymentCode ? (
                <CopyValue label={t("code")} value={how.paymentCode} copyLabel={t("copyCode")} />
              ) : null}
              {suggestedCents !== undefined && suggestedCents > 0 && amount ? (
                <CopyValue label={t("amount")} value={amount} copyLabel={t("copyAmount")} />
              ) : null}
              {how.previousDepositEmail && how.previousUntil ? (
                <Callout tone="warning">
                  {t.rich("previous", {
                    email: () => <strong>{how.previousDepositEmail}</strong>,
                    date: () => <Day day={how.previousUntil ?? ""} />,
                  })}
                </Callout>
              ) : null}
              {how.autodepositDeclared ? null : <Callout tone="info">{t("question")}</Callout>}
            </>
          ) : null}
          {interac && !how.depositEmail ? <Callout tone="info">{t("noAddress")}</Callout> : null}
          {words ? <p className="rounded-md border p-3 text-sm whitespace-pre-line">{words}</p> : null}
          {!interac && !words ? <p className="text-muted-foreground text-sm">{t("noWords")}</p> : null}
          {method === "CASH" ? <Callout tone="info">{t("cash")}</Callout> : null}
          {others.length > 0 ? (
            <p className="text-sm">{t("others", { methods: others.map((one) => tMethod(one)).join(", ") })}</p>
          ) : null}
          <p className="text-muted-foreground flex items-center gap-2 text-xs">
            <ShieldCheck aria-hidden className="size-4" />
            {t("safety")}
          </p>
        </div>
        <DialogFooter>
          <Button type="button" onClick={onPaid}>
            {t("paid")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** BR-4, BR-5: "J'ai payé". A warning of the core becomes one more step, never a dead end. */
function SignalDialog({
  rent,
  open,
  onOpenChange,
  onSent,
}: {
  rent: TenantRent;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSent: () => void;
}) {
  const t = useTranslations("payments.rent.signal");
  const tMethod = useTranslations("payments.signal.methods");
  const problem = useProblem();
  const locale = useLocale();
  const ids = { amount: useId(), sentOn: useId(), method: useId(), interac: useId(), charge: useId(), note: useId() };
  const [key, setKey] = useState(newKey);
  const [method, setMethod] = useState(rent.instructions.defaultMethod);
  const [warning, setWarning] = useState<{ kind: Warning; message: string | undefined }>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const day = today();
  const methods = rent.instructions.methods.length > 0 ? rent.instructions.methods : (["INTERAC"] as const);
  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setWarning(undefined);
      setError(undefined);
    }
  };
  const done = (outcome: Outcome) => {
    if (outcome.status === "done") {
      setKey(newKey());
      setWarning(undefined);
      setError(undefined);
      onSent();
    } else if (outcome.status === "warning") {
      setWarning({ kind: outcome.warning, message: outcome.message });
      setError(undefined);
    } else {
      setError(problem(outcome));
    }
  };
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-sm:top-auto max-sm:bottom-0 max-sm:max-h-[90dvh] max-sm:max-w-full max-sm:translate-y-0 max-sm:overflow-y-auto max-sm:rounded-b-none max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-lg">
        <form
          className="grid gap-4"
          action={(form) =>
            start(async () => {
              if (warning) form.set("confirmed", "true");
              done(await signalPaymentAction(rent.leaseId, key, form));
            })
          }
        >
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor={ids.amount}>{t("amount")}</Label>
              <Input
                id={ids.amount}
                name="amount"
                inputMode="decimal"
                required
                defaultValue={
                  rent.suggestedAmount && rent.suggestedAmount.amountCents > 0
                    ? (rent.suggestedAmount.amountCents / 100).toFixed(2)
                    : ""
                }
                onChange={() => setWarning(undefined)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={ids.sentOn}>{t("sentOn")}</Label>
              <Input
                id={ids.sentOn}
                name="sentOn"
                type="date"
                required
                defaultValue={day}
                max={day}
                min={shiftDay(day, -60)}
              />
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor={ids.method}>{t("method")}</Label>
              <NativeSelect
                id={ids.method}
                name="method"
                value={method}
                onChange={(event) => setMethod(event.target.value as typeof method)}
              >
                {methods.map((one) => (
                  <option key={one} value={one}>
                    {tMethod(one)}
                  </option>
                ))}
              </NativeSelect>
            </div>
            {method === "INTERAC" ? (
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor={ids.interac}>{t("interac")}</Label>
                <Input
                  id={ids.interac}
                  name="interacConfirmation"
                  maxLength={12}
                  pattern="[A-Za-z0-9]{8,12}"
                  autoComplete="off"
                  aria-describedby={`${ids.interac}-help`}
                />
                <p id={`${ids.interac}-help`} className="text-muted-foreground text-xs">
                  {t("interacHelp")}
                </p>
              </div>
            ) : null}
          </div>
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="link" className="h-auto justify-start p-0">
                {t("more")}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-3 grid gap-3">
              {rent.openCharges.length > 0 ? (
                <div className="grid gap-2">
                  <Label htmlFor={ids.charge}>{t("designated")}</Label>
                  <NativeSelect id={ids.charge} name="designatedEntryId" defaultValue="">
                    <option value="">{t("anyCharge")}</option>
                    {rent.openCharges.map((charge) => (
                      <option key={charge.entryId} value={charge.entryId}>
                        {`${charge.label} · ${formatMoney(charge.open.amountCents, locale)}`}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              ) : null}
              <div className="grid gap-2">
                <Label htmlFor={ids.note}>{t("note")}</Label>
                <Textarea id={ids.note} name="note" maxLength={NOTE_MAX} rows={2} />
              </div>
            </CollapsibleContent>
          </Collapsible>
          <div aria-live="polite" className="grid gap-2">
            {warning ? (
              <Callout tone="warning" title={t(`warnings.${warning.kind}`)}>
                {warning.message}
              </Callout>
            ) : null}
            {error ? <Callout tone="danger">{error}</Callout> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" pending={pending} aria-busy={pending}>
              {warning ? t("continue") : t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
