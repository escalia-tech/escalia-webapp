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

import {
  type Forwarding,
  KEYS_MAX,
  type LeaseMoveOut,
  type MoveOutOutcome,
  NOTE_MAX,
} from "../schemas/move-out.schema";
import { recordKeysAction } from "../server/move-out.actions";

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

/** FR-TEN-07 BR-1, BR-9: the move-out case on the lease page, for the landlord. */
export function LeaseMoveOutPanel({ view, today }: { view: LeaseMoveOut; today: string }) {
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
        <p className="text-muted-foreground text-xs">{t("readOnly", { date: day(view.dates.accessUntil) })}</p>
      </CardContent>
    </Card>
  );
}
