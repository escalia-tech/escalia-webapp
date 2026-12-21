"use client";

import { useId, useState, useTransition } from "react";

import { TruckIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatCalendarDate } from "@/lib/dates";
import { formatMoney } from "@/lib/format";

import {
  type Forwarding,
  KEYS_MAX,
  type LeaseMoveOut,
  type MoveOutOutcome,
  NOTE_MAX,
} from "../schemas/move-out.schema";
import { recordCreditRefundAction, recordKeysAction } from "../server/move-out.actions";

function KeysForm({ view, today, onDone }: { view: LeaseMoveOut; today: string; onDone: () => void }) {
  const t = useTranslations("leases.moveOut.landlord");
  const problems = useTranslations("leases.moveOut.problems");
  const id = useId();
  const [outcome, setOutcome] = useState<MoveOutOutcome | undefined>(undefined);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      action={(form) =>
        start(async () => {
          const result = await recordKeysAction(view.leaseId, form);
          setOutcome(result);
          if (result.status === "done") onDone();
        })
      }
    >
      <div className="grid gap-1">
        <label htmlFor={`${id}-on`} className="text-sm">
          {t("returnedOn")}
        </label>
        <Input
          id={`${id}-on`}
          name="returnedOn"
          type="date"
          max={today}
          required
          defaultValue={view.keys?.returnedOn ?? today}
        />
      </div>
      <div className="grid gap-1">
        <label htmlFor={`${id}-count`} className="text-sm">
          {t("count")}
        </label>
        <Input
          id={`${id}-count`}
          name="count"
          type="number"
          min={0}
          max={KEYS_MAX}
          required
          defaultValue={view.keys?.count ?? ""}
        />
      </div>
      <div className="grid gap-1 sm:col-span-2">
        <label htmlFor={`${id}-note`} className="text-sm">
          {t("note")}
        </label>
        <Textarea
          id={`${id}-note`}
          name="note"
          rows={2}
          maxLength={NOTE_MAX}
          placeholder={t("notePlaceholder")}
          defaultValue={view.keys?.note ?? ""}
        />
      </div>
      {outcome && outcome.status !== "done" ? (
        <Callout tone="danger" role="alert" className="sm:col-span-2">
          {outcome.status === "refused" ? (outcome.message ?? problems("refused")) : problems(outcome.reason)}
        </Callout>
      ) : null}
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}

function AddressLine({ forwarding }: { forwarding: Forwarding | null | undefined }) {
  const t = useTranslations("leases.moveOut.landlord");
  if (!forwarding) return t("addressMissing");
  if (forwarding.declined) return t("addressDeclined");
  return t("address", { address: forwarding.address ?? "" });
}

function CreditRefundForm({ view, creditCents, today }: { view: LeaseMoveOut; creditCents: number; today: string }) {
  const t = useTranslations("leases.moveOut.landlord.refund");
  const problems = useTranslations("leases.moveOut.problems");
  const id = useId();
  const locale = useLocale();
  const key = `credit-refund-${id}`;
  const [outcome, setOutcome] = useState<MoveOutOutcome | undefined>(undefined);
  const [pending, start] = useTransition();
  const [submitted, setSubmitted] = useState(false);
  return (
    <section className="bg-muted/30 grid gap-3 rounded-lg border p-4" aria-labelledby={`${id}-title`}>
      <div className="grid gap-1">
        <h3 id={`${id}-title`} className="font-medium">
          {t("title", { amount: formatMoney(creditCents, locale) ?? "" })}
        </h3>
        <p className="text-muted-foreground">{t("description")}</p>
      </div>
      {submitted ? (
        <p role="status" className="text-sm font-medium">
          {t("done")}
        </p>
      ) : (
        <form
          className="grid gap-3 sm:grid-cols-2"
          action={(form) =>
            start(async () => {
              const result = await recordCreditRefundAction(view.leaseId, key, form);
              setOutcome(result);
              if (result.status === "done") setSubmitted(true);
            })
          }
        >
          <div className="grid gap-1">
            <label htmlFor={`${id}-date`} className="text-sm">
              {t("date")}
            </label>
            <Input id={`${id}-date`} name="date" type="date" max={today} required defaultValue={today} />
          </div>
          <div className="grid gap-1">
            <label htmlFor={`${id}-amount`} className="text-sm">
              {t("amount")}
            </label>
            <Input
              id={`${id}-amount`}
              name="amount"
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              max={(creditCents / 100).toFixed(2)}
              required
              defaultValue={(creditCents / 100).toFixed(2)}
            />
          </div>
          <div className="grid gap-1">
            <label htmlFor={`${id}-method`} className="text-sm">
              {t("method")}
            </label>
            <select
              id={`${id}-method`}
              name="method"
              defaultValue="INTERAC"
              className="border-input bg-background ring-offset-background focus-visible:ring-ring h-10 rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              {(["INTERAC", "CHEQUE", "CASH", "BANK_TRANSFER", "OTHER"] as const).map((method) => (
                <option key={method} value={method}>
                  {t(`methods.${method}`)}
                </option>
              ))}
            </select>
          </div>
          {outcome && outcome.status !== "done" ? (
            <Callout tone="danger" role="alert" className="sm:col-span-2">
              {outcome.status === "refused" ? (outcome.message ?? problems("refused")) : problems(outcome.reason)}
            </Callout>
          ) : null}
          <div className="sm:col-span-2">
            <Button type="submit" disabled={pending}>
              {pending ? t("pending") : t("submit")}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

/** FR-TEN-07 BR-1, BR-9: the move-out case on the lease page, for the landlord. */
export function LeaseMoveOutPanel({
  view,
  today,
  creditCents,
}: {
  view: LeaseMoveOut;
  today: string;
  creditCents?: number;
}) {
  const t = useTranslations("leases.moveOut.landlord");
  const causes = useTranslations("leases.moveOut.causes");
  const locale = useLocale();
  const day = (value: string) => formatCalendarDate(value, locale);
  const [editing, setEditing] = useState(!view.keys);
  const keys = view.keys;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TruckIcon aria-hidden className="size-5" />
          {t("title", { date: day(view.dates.endDate) })}
        </CardTitle>
        <CardDescription>
          {causes(view.cause)} · {view.opened ? t("opened") : t("opensOn", { date: day(view.dates.opensOn) })}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5 text-sm">
        <section className="grid gap-2">
          <h3 className="font-medium">{t("people")}</h3>
          <ul className="grid gap-2">
            {view.people.map((person) => (
              <li key={person.personId} className="grid gap-0.5">
                <span>{person.name}</span>
                <span className="text-muted-foreground">
                  <AddressLine forwarding={person.forwarding} />
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium">{t("keys")}</h3>
            {keys ? (
              <Badge variant={keys.confirmedAt ? "default" : "secondary"}>
                {keys.confirmedAt ? t("confirmed") : t("unconfirmed")}
              </Badge>
            ) : null}
          </div>
          {keys && !editing ? (
            <div className="flex flex-wrap items-center gap-2">
              <span>
                {t("recorded", { count: keys.count, date: day(keys.returnedOn) })}
                {keys.note ? ` · ${keys.note}` : ""}
              </span>
              <Button type="button" variant="link" className="h-auto p-0" onClick={() => setEditing(true)}>
                {t("change")}
              </Button>
            </div>
          ) : (
            <KeysForm view={view} today={today} onDone={() => setEditing(false)} />
          )}
        </section>
        {creditCents && creditCents > 0 ? (
          <CreditRefundForm view={view} creditCents={creditCents} today={today} />
        ) : null}
        <p className="text-muted-foreground text-xs">{t("readOnly", { date: day(view.dates.accessUntil) })}</p>
      </CardContent>
    </Card>
  );
}
