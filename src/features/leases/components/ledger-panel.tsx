"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";

import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/info-tip";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { formatCalendarDate } from "@/lib/dates";

import {
  correctable,
  type LeaseLedger,
  type LedgerEntry,
  MANUAL_TYPES,
  openCharges,
  PAYMENT_METHODS,
  pick,
} from "../schemas/ledger.schema";
import {
  addEntryAction,
  preparePaymentAttemptAction,
  recordPaymentAction,
  reverseEntryAction,
} from "../server/ledger.actions";
import type { LedgerOutcome } from "../server/ledger.service";

const SELECT = "border-input bg-background h-9 rounded-md border px-2 text-sm";
type Message = { tone: "success" | "danger"; text: string };

function newKey(): string {
  return crypto.randomUUID();
}

/** Says what happened in the page's words: the core's refusal when we have no words of our own. */
function useOutcome(setMessage: (message: Message) => void) {
  const t = useTranslations("leases");
  const router = useRouter();
  return (done: string) => (outcome: LedgerOutcome) => {
    if (outcome.status === "done") {
      router.refresh();
      setMessage({ tone: "success", text: done });
    } else if (outcome.status === "refused") {
      setMessage({
        tone: "danger",
        text: outcome.reason ? t(`refusals.${outcome.reason}`) : (outcome.message ?? t("refused")),
      });
    } else if (outcome.status === "invalid") {
      setMessage({ tone: "danger", text: t(`ledger.invalid.${outcome.reason}`) });
    } else {
      setMessage({ tone: "danger", text: t(`ledger.payment.${outcome.status}`) });
    }
  };
}

function Money({ cents }: { cents: number }) {
  const format = useFormatter();
  return <span>{format.number(cents / 100, { style: "currency", currency: "CAD" })}</span>;
}

function EntryRow({
  leaseId,
  entry,
  onDone,
}: {
  leaseId: string;
  entry: LedgerEntry;
  onDone: (outcome: LedgerOutcome) => void;
}) {
  const t = useTranslations("leases.ledger");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(newKey);
  const [pending, start] = useTransition();
  const field = useId();
  return (
    <tr className="border-t align-top max-sm:grid max-sm:grid-cols-3 max-sm:gap-x-3 max-sm:rounded-lg max-sm:border max-sm:p-3">
      <td className="py-2 pr-3 whitespace-nowrap max-sm:col-span-3 max-sm:py-0 max-sm:font-medium">
        {formatCalendarDate(entry.effectiveOn, locale)}
      </td>
      <td className="py-2 pr-3 max-sm:col-span-3">
        <div>{pick(entry.description, locale)}</div>
        <div className="mt-1 flex flex-wrap gap-1">
          {entry.reversed ? <Badge variant="outline">{t("corrected")}</Badge> : null}
          {entry.reverses ? <Badge variant="secondary">{t("correction")}</Badge> : null}
          {entry.backdatedOn ? (
            <Badge variant="outline">
              {t("backdated", {
                date: formatCalendarDate(entry.backdatedOn, locale),
              })}
            </Badge>
          ) : null}
        </div>
      </td>
      <td
        data-label={t("columns.charge")}
        className="max-sm:before:text-muted-foreground py-2 pr-3 text-right max-sm:text-left max-sm:before:block max-sm:before:text-xs max-sm:before:content-[attr(data-label)]"
      >
        {entry.chargeCents > 0 ? <Money cents={entry.chargeCents} /> : null}
      </td>
      <td
        data-label={t("columns.payment")}
        className="max-sm:before:text-muted-foreground py-2 pr-3 text-right max-sm:text-left max-sm:before:block max-sm:before:text-xs max-sm:before:content-[attr(data-label)]"
      >
        {entry.paymentCents > 0 ? <Money cents={entry.paymentCents} /> : null}
      </td>
      <td
        data-label={t("columns.balance")}
        className="max-sm:before:text-muted-foreground py-2 pr-3 text-right font-medium max-sm:text-left max-sm:before:block max-sm:before:text-xs max-sm:before:content-[attr(data-label)]"
      >
        <Money cents={entry.balanceCents} />
      </td>
      <td className="py-2 max-sm:col-span-3">
        {correctable(entry) && !open ? (
          <Button type="button" variant="outline" onClick={() => setOpen(true)}>
            {t("correct")}
          </Button>
        ) : null}
        {correctable(entry) && open ? (
          <form
            className="grid gap-1"
            action={(form) =>
              start(async () => {
                const outcome = await reverseEntryAction(leaseId, entry.id, key, form);
                if (outcome.status === "done") setOpen(false);
                setKey(newKey());
                onDone(outcome);
              })
            }
          >
            <label htmlFor={field} className="text-xs">
              {t("correctReason")}
            </label>
            <Input id={field} name="reason" required maxLength={200} />
            <Button type="submit" variant="outline" disabled={pending}>
              {t("correctConfirm")}
            </Button>
          </form>
        ) : null}
      </td>
    </tr>
  );
}

function PaymentForm({
  leaseId,
  view,
  businessDate,
  onDone,
}: {
  leaseId: string;
  view: LeaseLedger;
  businessDate?: string;
  onDone: (o: LedgerOutcome) => void;
}) {
  const t = useTranslations("leases.ledger");
  const locale = useLocale();
  const router = useRouter();
  const storageKey = `escalia:payment-attempt:${leaseId}`;
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState<string>();
  const [reviewed, setReviewed] = useState(false);
  const [resolution, setResolution] = useState<"unknown" | "conflict" | "session">("unknown");
  const [storageError, setStorageError] = useState(false);
  const submitting = useRef(false);
  const [pending, start] = useTransition();
  const id = useId();
  const charges = openCharges(view.entries);

  useEffect(() => {
    try {
      setAttempt(sessionStorage.getItem(storageKey) ?? undefined);
      setReady(true);
    } catch {
      setStorageError(true);
    }
  }, [storageKey]);

  function clearAttempt() {
    try {
      sessionStorage.removeItem(storageKey);
      setAttempt(undefined);
      setReviewed(false);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  async function submit(token: string, recovering: boolean) {
    try {
      const outcome = await recordPaymentAction(leaseId, token);
      if (outcome.status === "unknown" || outcome.status === "conflict" || outcome.status === "session") {
        setResolution(outcome.status);
        setReviewed(false);
        return;
      }
      if (outcome.status === "done" || !recovering) clearAttempt();
      onDone(outcome);
    } catch {
      setResolution("unknown");
      setReviewed(false);
    }
  }

  if (attempt) {
    return (
      <div className="grid gap-2">
        <h3 className="font-medium">{t("payment.title")}</h3>
        <Callout tone="warning">
          <p role="status">{t(pending ? "payment.pending" : `payment.${resolution}`)}</p>
        </Callout>
        {storageError ? <Callout tone="danger">{t("payment.storage")}</Callout> : null}
        <div className="flex flex-wrap gap-2">
          {resolution === "unknown" ? (
            <Button type="button" disabled={pending} onClick={() => start(async () => submit(attempt, true))}>
              {t("payment.resume")}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() =>
              start(() => {
                router.refresh();
                document.getElementById("payment-ledger-entries")?.focus();
                setReviewed(true);
              })
            }
          >
            {t("payment.review")}
          </Button>
          {reviewed ? (
            <Button type="button" variant="outline" disabled={pending} onClick={clearAttempt}>
              {t("payment.closeAttempt")}
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      aria-labelledby={`${id}-title`}
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || pending || attempt || submitting.current) return;
        submitting.current = true;
        const form = new FormData(event.currentTarget);
        start(async () => {
          try {
            const prepared = await preparePaymentAttemptAction(leaseId, form);
            if (prepared.status !== "prepared") {
              onDone(prepared);
              return;
            }
            sessionStorage.setItem(storageKey, prepared.token);
            setAttempt(prepared.token);
            await submit(prepared.token, false);
          } catch {
            setStorageError(true);
          } finally {
            submitting.current = false;
          }
        });
      }}
    >
      {storageError ? (
        <Callout tone="danger" className="sm:col-span-2">
          {t("payment.storage")}
        </Callout>
      ) : null}
      <p role="status" className="sr-only">
        {pending ? t("payment.pending") : null}
      </p>
      <h3 id={`${id}-title`} className="font-medium sm:col-span-2">
        {t("payment.title")}
      </h3>
      <label htmlFor={`${id}-date`} className="grid gap-1 text-sm">
        {t("payment.date")}
        <Input id={`${id}-date`} name="date" type="date" required defaultValue={businessDate} max={businessDate} />
      </label>
      <label htmlFor={`${id}-amount`} className="grid gap-1 text-sm">
        {t("payment.amount")}
        <Input id={`${id}-amount`} name="amount" inputMode="decimal" required />
      </label>
      <label htmlFor={`${id}-method`} className="grid gap-1 text-sm">
        {t("payment.method")}
        <select id={`${id}-method`} name="method" defaultValue="INTERAC" className={SELECT}>
          {PAYMENT_METHODS.map((method) => (
            <option key={method} value={method}>
              {t(`methods.${method}`)}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor={`${id}-designated`} className="grid gap-1 text-sm">
        {t("payment.designated")}
        <select id={`${id}-designated`} name="designated" defaultValue="" className={SELECT}>
          <option value="">{t("payment.oldest")}</option>
          {charges.map((charge) => (
            <option key={charge.id} value={charge.id}>
              {pick(charge.description, locale)}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor={`${id}-note`} className="grid gap-1 text-sm sm:col-span-2">
        {t("payment.note")}
        <Input id={`${id}-note`} name="note" maxLength={200} />
      </label>
      <p className="text-muted-foreground text-xs sm:col-span-2">{t("payment.hint")}</p>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={!ready || pending || view.blocked}>
          {t("payment.submit")}
        </Button>
      </div>
    </form>
  );
}

function EntryForm({
  leaseId,
  blocked,
  businessDate,
  onDone,
}: {
  leaseId: string;
  blocked: boolean;
  businessDate?: string;
  onDone: (o: LedgerOutcome) => void;
}) {
  const t = useTranslations("leases.ledger");
  const [key, setKey] = useState(newKey);
  const [pending, start] = useTransition();
  const id = useId();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      action={(form) =>
        start(async () => {
          const outcome = await addEntryAction(leaseId, key, form);
          if (outcome.status === "done") setKey(newKey());
          onDone(outcome);
        })
      }
    >
      <h3 className="font-medium sm:col-span-2">{t("entry.title")}</h3>
      <label htmlFor={`${id}-type`} className="grid gap-1 text-sm">
        {t("entry.type")}
        <select id={`${id}-type`} name="type" defaultValue="OTHER_CHARGE" className={SELECT}>
          {MANUAL_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`types.${type}`)}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor={`${id}-date`} className="grid gap-1 text-sm">
        {t("entry.date")}
        <Input id={`${id}-date`} name="date" type="date" required defaultValue={businessDate} />
      </label>
      <label htmlFor={`${id}-amount`} className="grid gap-1 text-sm">
        {t("entry.amount")}
        <Input id={`${id}-amount`} name="amount" inputMode="decimal" required />
      </label>
      <label htmlFor={`${id}-reason`} className="grid gap-1 text-sm">
        {t("entry.reason")}
        <Input id={`${id}-reason`} name="reason" required maxLength={200} />
      </label>
      <p className="text-muted-foreground text-xs sm:col-span-2">{t("entry.hint")}</p>
      <div className="sm:col-span-2">
        <Button type="submit" variant="outline" disabled={pending || blocked}>
          {t("entry.submit")}
        </Button>
      </div>
    </form>
  );
}

/** FR-LEDG-01: what the tenants owe and paid, the age of the debt, a payment, an entry by hand and a correction. */
export function LedgerPanel({
  leaseId,
  ledger: view,
  businessDate,
}: {
  leaseId: string;
  ledger: LeaseLedger;
  businessDate?: string;
}) {
  const t = useTranslations("leases.ledger");
  const [message, setMessage] = useState<Message | undefined>();
  const outcome = useOutcome(setMessage);
  const ageing = [
    ["current", view.ageing.currentCents],
    ["d1", view.ageing.days1to7Cents],
    ["d8", view.ageing.days8to21Cents],
    ["d22", view.ageing.days22PlusCents],
  ] as const;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5 text-sm">
        <div aria-live="polite">{message ? <Callout tone={message.tone}>{message.text}</Callout> : null}</div>
        {view.blocked ? <Callout tone="warning">{t("blocked")}</Callout> : null}
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">
              {t("balance")}
              <InfoTip help="ledger.balance" term={t("balance")} />
            </dt>
            <dd className="text-2xl font-semibold">
              <Money cents={view.balanceCents} />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              {t("credit")}
              <InfoTip help="ledger.credit" term={t("credit")} />
            </dt>
            <dd className="text-2xl font-semibold">
              <Money cents={view.creditCents} />
            </dd>
          </div>
        </dl>
        <div>
          <h3 className="mb-1 font-medium">{t("ageing.title")}</h3>
          <dl className="grid gap-2 sm:grid-cols-4">
            {ageing.map(([name, cents]) => (
              <div key={name}>
                <dt className="text-muted-foreground text-xs">{t(`ageing.${name}`)}</dt>
                <dd>
                  <Money cents={cents} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <PaymentForm leaseId={leaseId} view={view} businessDate={businessDate} onDone={outcome(t("payment.done"))} />
        <EntryForm
          leaseId={leaseId}
          blocked={view.blocked}
          businessDate={businessDate}
          onDone={outcome(t("entry.done"))}
        />
        <section id="payment-ledger-entries" tabIndex={-1} aria-label={t("title")} className="overflow-x-auto">
          {view.entries.length === 0 ? (
            <p className="text-muted-foreground">{t("empty")}</p>
          ) : (
            <table className="w-full text-left max-sm:block">
              <thead className="text-muted-foreground text-xs max-sm:sr-only">
                <tr>
                  <th className="pr-3 font-normal">{t("columns.date")}</th>
                  <th className="pr-3 font-normal">{t("columns.description")}</th>
                  <th className="pr-3 text-right font-normal">{t("columns.charge")}</th>
                  <th className="pr-3 text-right font-normal">{t("columns.payment")}</th>
                  <th className="pr-3 text-right font-normal">{t("columns.balance")}</th>
                  <th className="font-normal">{t("columns.actions")}</th>
                </tr>
              </thead>
              <tbody className="max-sm:grid max-sm:gap-3">
                {view.entries.map((entry) => (
                  <EntryRow key={entry.id} leaseId={leaseId} entry={entry} onDone={outcome(t("entry.corrected"))} />
                ))}
              </tbody>
            </table>
          )}
        </section>
        <div>
          <a className="underline" href={`/api/bff/ledger/csv?leaseId=${leaseId}`} download>
            {t("csv")}
          </a>
        </div>
      </CardContent>
    </Card>
  );
}
