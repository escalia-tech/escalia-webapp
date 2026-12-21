"use client";

import { useRef, useState, useTransition } from "react";

import { useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { withUndo } from "@/components/feedback/undo";
import { CONTROL } from "@/components/forms/control";
import { FormField } from "@/components/forms/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatCalendarDate } from "@/lib/dates";

import {
  type EventField,
  type EventOutcome,
  type EventProblem,
  endsLease,
  eventFieldProblem,
  eventProblem,
  isRequest,
  type LeaseEvent,
  type LeaseEventList,
  RECORDABLE_EVENT_TYPES,
  type RecordableEventType,
} from "../schemas/lease-events.schema";
import { answerLeaseEventAction, cancelLeaseEventAction, recordLeaseEventAction } from "../server/lease-events.actions";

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
  const [invalidReason, setInvalidReason] = useState<EventProblem>();
  const errorFor = (field: EventField) => {
    const problem = eventFieldProblem(invalidReason, field);
    return problem ? t(`problems.${problem}`) : undefined;
  };
  return (
    <form
      className="grid gap-2 rounded-md border p-3 text-sm sm:grid-cols-2"
      onChange={() => setInvalidReason(undefined)}
      action={(data) =>
        start(async () => {
          const next = await answerLeaseEventAction(leaseId, event.id, data);
          setInvalidReason(next.status === "invalid" ? next.reason : undefined);
          onOutcome(next);
        })
      }
    >
      <p className="text-muted-foreground text-xs sm:col-span-2">{t("answer.rule")}</p>
      <FormField label={t("answer.label")}>
        <select name="answer" defaultValue="consent" className={CONTROL}>
          <option value="consent">{t("answer.consent")}</option>
          <option value="refuse">{t("answer.refuse")}</option>
        </select>
      </FormField>
      <FormField label={t("answer.expenses")} error={errorFor("expenses")}>
        <Input name="expenses" inputMode="decimal" />
      </FormField>
      <FormField label={t("answer.reason")} error={errorFor("reason")} className="sm:col-span-2">
        <Input name="reason" />
      </FormField>
      <div className="sm:col-span-2">
        <Button type="submit" variant="outline" pending={pending}>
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
  const [invalidReason, setInvalidReason] = useState<EventProblem>();
  const reasonError = eventFieldProblem(invalidReason, "reason");
  return (
    <div className="flex flex-wrap items-end gap-2 text-sm">
      <FormField label={t("cancel.reason")} error={reasonError ? t(`problems.${reasonError}`) : undefined}>
        <Input
          value={reason}
          onChange={(change) => {
            setReason(change.target.value);
            setInvalidReason(undefined);
          }}
        />
      </FormField>
      <Button
        type="button"
        variant="ghost"
        disabled={pending}
        onClick={() =>
          withUndo(t("cancel.cancelling"), tCommon("undo"), () =>
            start(async () => {
              const next = await cancelLeaseEventAction(leaseId, event.id, reason);
              setInvalidReason(next.status === "invalid" ? next.reason : undefined);
              onOutcome(next);
            }),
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

/** A current tenant who can assign the lease (FR-LEASE-06 BR-4). */
export type Assignor = { personId: string; legalName: string };

function Recording({
  leaseId,
  assignors,
  onOutcome,
}: {
  leaseId: string;
  assignors: readonly Assignor[];
  onOutcome: (o: EventOutcome) => void;
}) {
  const t = useTranslations("leases.events");
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<RecordableEventType>("ASSIGNMENT_REQUEST");
  const [pending, start] = useTransition();
  const [invalidReason, setInvalidReason] = useState<EventProblem>();
  const form = useRef<HTMLFormElement>(null);
  const errorFor = (field: EventField) => {
    const problem = eventFieldProblem(invalidReason, field);
    return problem ? t(`problems.${problem}`) : undefined;
  };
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
      onChange={() => setInvalidReason(undefined)}
      action={(data) =>
        start(async () => {
          const outcome = await recordLeaseEventAction(leaseId, data);
          setInvalidReason(outcome.status === "invalid" ? outcome.reason : undefined);
          onOutcome(outcome);
          if (outcome.status === "done") setOpen(false);
        })
      }
    >
      <h3 className="font-medium sm:col-span-2">{t("record.title")}</h3>
      <FormField label={t("record.type")} error={errorFor("type")}>
        <select
          name="type"
          value={type}
          className={CONTROL}
          onChange={(change) => setType(change.target.value as RecordableEventType)}
        >
          {RECORDABLE_EVENT_TYPES.map((one) => (
            <option key={one} value={one}>
              {t(`types.${one}`)}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label={t("record.receivedOn")} error={errorFor("receivedOn")}>
        <Input name="receivedOn" type="date" required />
      </FormField>
      <FormField label={endsLease(type) ? t("record.endsOn") : t("record.effectiveOn")} error={errorFor("effectiveOn")}>
        <Input name="effectiveOn" type="date" required={endsLease(type)} />
      </FormField>
      {isRequest(type) ? (
        <FormField label={t("record.person")} error={errorFor("proposedPerson")}>
          <Input name="proposedPerson" required />
        </FormField>
      ) : null}
      {type === "ASSIGNMENT_REQUEST" && assignors.length > 0 ? (
        <fieldset className="grid gap-3 sm:col-span-2 sm:grid-cols-2" data-testid="assignment-fields">
          <p className="text-muted-foreground text-xs sm:col-span-2">{t("record.assignment")}</p>
          <FormField label={t("record.assignor")} error={errorFor("assignorPersonId")}>
            <select
              name="assignorPersonId"
              className={CONTROL}
              defaultValue={assignors.length === 1 ? assignors[0]?.personId : ""}
            >
              {assignors.length > 1 ? <option value="" /> : null}
              {assignors.map((one) => (
                <option key={one.personId} value={one.personId}>
                  {one.legalName}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label={t("record.assigneeEmail")} error={errorFor("assigneeEmail")}>
            <Input name="assigneeEmail" type="email" autoComplete="off" maxLength={254} />
          </FormField>
          <FormField label={t("record.assigneeLanguage")}>
            <select name="assigneeLanguage" className={CONTROL} defaultValue="fr">
              <option value="fr">{t("record.languages.fr")}</option>
              <option value="en">{t("record.languages.en")}</option>
            </select>
          </FormField>
        </fieldset>
      ) : null}
      <FormField label={t("record.notes")} className="sm:col-span-2">
        <Input name="notes" />
      </FormField>
      {type === "NON_RENEWAL_BY_LANDLORD" || type === "DEATH_OF_TENANT" || type === "STATUTORY_RESILIATION" ? (
        <div className="sm:col-span-2">
          <Callout tone="warning">{t("record.counsel")}</Callout>
        </div>
      ) : null}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" pending={pending}>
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
export function LeaseEventsPanel({
  leaseId,
  events,
  assignors = [],
}: {
  leaseId: string;
  events: LeaseEventList | null;
  assignors?: readonly Assignor[];
}) {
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
              {event.assignment ? (
                <p>{t("assignedTo", { name: event.assignment.assigneeName, email: event.assignment.assigneeEmail })}</p>
              ) : null}
              {!event.assignment && event.proposedPerson ? <p>{event.proposedPerson}</p> : null}
              {event.warning === "OUTSIDE_NOTICE_WINDOW" ? (
                <Callout tone="warning" data-testid="lease-event-late">
                  {t("late")}
                </Callout>
              ) : null}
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
        <Recording leaseId={leaseId} assignors={assignors} onOutcome={outcome} />
      </CardContent>
    </Card>
  );
}
