"use client";

import { useId, useRef, useState, useTransition } from "react";

import { useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { withUndo } from "@/components/feedback/undo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatCalendarDate } from "@/lib/dates";

import {
  type EventOutcome,
  endsLease,
  eventProblem,
  isRequest,
  type LeaseEvent,
  type LeaseEventList,
  RECORDABLE_EVENT_TYPES,
  type RecordableEventType,
} from "../schemas/lease-events.schema";
import { answerLeaseEventAction, cancelLeaseEventAction, recordLeaseEventAction } from "../server/lease-events.actions";

const SELECT = "border-input bg-background h-9 rounded-md border px-2 text-sm";

/** One open request: the landlord consents, or refuses with a serious reason (FR-LEASE-06 BR-3). */
function AnswerForm({
  leaseId,
  event,
  onOutcome,
}: {
  leaseId: string;
  event: LeaseEvent;
  onOutcome: (o: EventOutcome) => void;
}) {
  const t = useTranslations("leases.events");
  const [pending, start] = useTransition();
  const id = useId();
  return (
    <form
      className="grid gap-2 rounded-md border p-3 text-sm sm:grid-cols-2"
      action={(data) => start(async () => onOutcome(await answerLeaseEventAction(leaseId, event.id, data)))}
    >
      <p className="text-muted-foreground text-xs sm:col-span-2">{t("answer.rule")}</p>
      <label htmlFor={`${id}-answer`} className="grid gap-1">
        {t("answer.label")}
        <select id={`${id}-answer`} name="answer" defaultValue="consent" className={SELECT}>
          <option value="consent">{t("answer.consent")}</option>
          <option value="refuse">{t("answer.refuse")}</option>
        </select>
      </label>
      <label htmlFor={`${id}-expenses`} className="grid gap-1">
        {t("answer.expenses")}
        <Input id={`${id}-expenses`} name="expenses" inputMode="decimal" />
      </label>
      <label htmlFor={`${id}-reason`} className="grid gap-1 sm:col-span-2">
        {t("answer.reason")}
        <Input id={`${id}-reason`} name="reason" />
      </label>
      <div className="sm:col-span-2">
        <Button type="submit" variant="outline" disabled={pending}>
          {t("answer.submit")}
        </Button>
      </div>
    </form>
  );
}

/** BR-12: a mistaken event is cancelled with a reason, never deleted. */
function CancelForm({
  leaseId,
  event,
  onOutcome,
}: {
  leaseId: string;
  event: LeaseEvent;
  onOutcome: (o: EventOutcome) => void;
}) {
  const t = useTranslations("leases.events");
  const tCommon = useTranslations("common.confirm");
  const [pending, start] = useTransition();
  const [reason, setReason] = useState("");
  const id = useId();
  return (
    <div className="flex flex-wrap items-end gap-2 text-sm">
      <label htmlFor={`${id}-cancel`} className="grid gap-1">
        {t("cancel.reason")}
        <Input id={`${id}-cancel`} value={reason} onChange={(change) => setReason(change.target.value)} />
      </label>
      <Button
        type="button"
        variant="ghost"
        disabled={pending}
        onClick={() =>
          withUndo(t("cancel.cancelling"), tCommon("undo"), () =>
            start(async () => onOutcome(await cancelLeaseEventAction(leaseId, event.id, reason))),
          )
        }
      >
        {t("cancel.submit")}
      </Button>
    </div>
  );
}

function Deadline({ event }: { event: LeaseEvent }) {
  const t = useTranslations("leases.events");
  const locale = useLocale();
  if (!event.responseDueOn || event.state !== "OPEN") return null;
  return (
    <p className="text-sm">
      {t("deadline", {
        date: formatCalendarDate(event.responseDueOn, locale),
        days: event.daysLeft ?? 0,
      })}
    </p>
  );
}

function Recording({ leaseId, onOutcome }: { leaseId: string; onOutcome: (o: EventOutcome) => void }) {
  const t = useTranslations("leases.events");
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<RecordableEventType>("ASSIGNMENT_REQUEST");
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  if (!open) {
    return (
      <div>
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          {t("record.open")}
        </Button>
      </div>
    );
  }
  return (
    <form
      ref={form}
      className="grid gap-3 rounded-md border p-3 sm:grid-cols-2"
      action={(data) =>
        start(async () => {
          const outcome = await recordLeaseEventAction(leaseId, data);
          onOutcome(outcome);
          if (outcome.status === "done") setOpen(false);
        })
      }
    >
      <h3 className="font-medium sm:col-span-2">{t("record.title")}</h3>
      <label htmlFor={`${id}-type`} className="grid gap-1 text-sm">
        {t("record.type")}
        <select
          id={`${id}-type`}
          name="type"
          value={type}
          className={SELECT}
          onChange={(change) => setType(change.target.value as RecordableEventType)}
        >
          {RECORDABLE_EVENT_TYPES.map((one) => (
            <option key={one} value={one}>
              {t(`types.${one}`)}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor={`${id}-received`} className="grid gap-1 text-sm">
        {t("record.receivedOn")}
        <Input id={`${id}-received`} name="receivedOn" type="date" required />
      </label>
      <label htmlFor={`${id}-effective`} className="grid gap-1 text-sm">
        {endsLease(type) ? t("record.endsOn") : t("record.effectiveOn")}
        <Input id={`${id}-effective`} name="effectiveOn" type="date" required={endsLease(type)} />
      </label>
      {isRequest(type) ? (
        <label htmlFor={`${id}-person`} className="grid gap-1 text-sm">
          {t("record.person")}
          <Input id={`${id}-person`} name="proposedPerson" required />
        </label>
      ) : null}
      <label htmlFor={`${id}-notes`} className="grid gap-1 text-sm sm:col-span-2">
        {t("record.notes")}
        <Input id={`${id}-notes`} name="notes" />
      </label>
      {type === "NON_RENEWAL_BY_LANDLORD" || type === "DEATH_OF_TENANT" || type === "STATUTORY_RESILIATION" ? (
        <div className="sm:col-span-2">
          <Callout tone="warning">{t("record.counsel")}</Callout>
        </div>
      ) : null}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {t("record.submit")}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          {t("record.close")}
        </Button>
      </div>
    </form>
  );
}

/** FR-LEASE-06 section 6: "Événements du bail", the timeline of the lease with the days left on each open deadline. */
export function LeaseEventsPanel({ leaseId, events }: { leaseId: string; events: LeaseEventList | null }) {
  const t = useTranslations("leases.events");
  const locale = useLocale();
  const [problem, setProblem] = useState<string>();
  function outcome(next: EventOutcome) {
    setProblem(eventProblem(next));
  }
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        {events === null ? <Callout tone="warning">{t("unavailable")}</Callout> : null}
        {problem ? <Callout tone="danger">{t(`problems.${problem}` as never)}</Callout> : null}
        {events?.events.length === 0 ? <p className="text-muted-foreground">{t("empty")}</p> : null}
        <ul className="grid gap-3">
          {events?.events.map((event) => (
            <li key={event.id} className="grid gap-2 rounded-md border p-3" data-testid="lease-event">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{t(`types.${event.type}`)}</strong>
                <Badge variant="outline">{t(`states.${event.state}`)}</Badge>
              </div>
              <p className="text-muted-foreground text-xs">
                {t("receivedOn", { date: formatCalendarDate(event.receivedOn, locale) })}
                {event.effectiveOn
                  ? ` · ${t("effectiveOn", { date: formatCalendarDate(event.effectiveOn, locale) })}`
                  : ""}
              </p>
              {event.proposedPerson ? <p>{event.proposedPerson}</p> : null}
              {event.outcomeReason ? <p className="text-muted-foreground">{event.outcomeReason}</p> : null}
              {event.state === "DEEMED_ACCEPTED" ? <p className="text-xs">{t("deemed")}</p> : null}
              <Deadline event={event} />
              {event.state === "OPEN" && isRequest(event.type as RecordableEventType) ? (
                <AnswerForm leaseId={leaseId} event={event} onOutcome={outcome} />
              ) : null}
              {event.state === "OPEN" || event.state === "ACCEPTED" ? (
                <CancelForm leaseId={leaseId} event={event} onOutcome={outcome} />
              ) : null}
            </li>
          ))}
        </ul>
        <Recording leaseId={leaseId} onOutcome={outcome} />
      </CardContent>
    </Card>
  );
}
