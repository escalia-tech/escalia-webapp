"use client";

import { type ReactNode, useId, useState, useTransition } from "react";

import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { LegalDisclaimer } from "@/components/legal/legal-disclaimer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RenewalSendDateField } from "@/features/leases/components/renewal-send-date-field";
import { downloadAction } from "@/features/portfolio/server/documents.actions";
import { Day, Money } from "@/features/rent-payments/components/shared";
import { Link, useRouter } from "@/i18n/navigation";
import { formatCalendarDate } from "@/lib/dates";

import {
  ANSWERS,
  awaitingAnswer,
  awaitingReceipt,
  type CalculationChoice,
  canPrepare,
  canWithdraw,
  currentNotice,
  INVALID_FIELDS,
  increasePercent,
  type ModificationNotice,
  type NoticeOutcome,
  type NoticeRecipient,
  PROOF_METHODS,
} from "../schemas/renewal-notices.schema";
import {
  prepareNoticeAction,
  recordDeliveryAction,
  recordPaperAnswerAction,
  sendNoticeAction,
  signNoticeAction,
  withdrawNoticeAction,
} from "../server/renewal-notices.actions";

const SELECT = "bg-background h-11 rounded-md border px-2";

const dollars = (cents: number) => (cents / 100).toFixed(2);

export function invalidKey(field: string): `invalid.${(typeof INVALID_FIELDS)[number] | "generic"}` {
  const known = INVALID_FIELDS.find((one) => one === field);
  return known ? `invalid.${known}` : "invalid.generic";
}

/** Runs one action, refreshes the page when it is done, and says plainly why it was refused. */
function useNoticeAction() {
  const t = useTranslations("leases.renewalNotice");
  const [pending, run] = useTransition();
  const [message, setMessage] = useState<string>();
  const router = useRouter();
  function perform(action: () => Promise<NoticeOutcome>) {
    setMessage(undefined);
    run(async () => {
      try {
        const result = await action();
        if (result.status === "done") {
          if (result.signHere) router.push(result.signHere as `/${string}`);
          else router.refresh();
        } else if (result.status === "invalid") setMessage(t(invalidKey(result.field)));
        else setMessage(result.message ?? t("error"));
      } catch {
        setMessage(t("error"));
      }
    });
  }
  const error = message ? (
    <Callout tone="danger" role="alert">
      {message}
    </Callout>
  ) : null;
  return { pending, perform, error };
}

function NoticeForm({
  label,
  action,
  children,
}: {
  label: string;
  action: (form: FormData) => Promise<NoticeOutcome>;
  children: ReactNode;
}) {
  const { pending, perform, error } = useNoticeAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        perform(() => action(form));
      }}
    >
      <fieldset disabled={pending} className="grid gap-3">
        {children}
        <Button className="justify-self-start" pending={pending} type="submit">
          {label}
        </Button>
      </fieldset>
      {error}
    </form>
  );
}

function ActionButton({
  label,
  action,
  variant,
}: {
  label: string;
  action: () => Promise<NoticeOutcome>;
  variant?: "outline" | "destructive";
}) {
  const { pending, perform, error } = useNoticeAction();
  return (
    <div className="grid justify-items-start gap-2">
      <Button type="button" variant={variant} pending={pending} onClick={() => perform(action)}>
        {label}
      </Button>
      {error}
    </div>
  );
}

function Download({ documentId, label }: { documentId: string; label: string }) {
  const t = useTranslations("leases.renewalNotice");
  const [pending, run] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <div className="grid justify-items-start gap-2">
      <Button
        type="button"
        variant="outline"
        pending={pending}
        onClick={() =>
          run(async () => {
            setFailed(false);
            try {
              const result = await downloadAction(documentId);
              if (result.status === "link") window.location.assign(result.url);
              else setFailed(true);
            } catch {
              setFailed(true);
            }
          })
        }
      >
        {label}
      </Button>
      {failed ? (
        <Callout tone="danger" role="alert">
          {t("error")}
        </Callout>
      ) : null}
    </div>
  );
}

function PrepareForm({
  leaseId,
  currentRentCents,
  calculations,
}: {
  leaseId: string;
  currentRentCents: number;
  calculations: CalculationChoice[];
}) {
  const t = useTranslations("leases.renewalNotice");
  const format = useFormatter();
  const locale = useLocale();
  const id = useId();
  const [rent, setRent] = useState(() => (calculations[0] ? dollars(calculations[0].newRentCents) : ""));
  return (
    <NoticeForm label={t("prepare")} action={(form) => prepareNoticeAction(leaseId, form)}>
      <p className="text-muted-foreground text-sm">
        {t("currentRent")} <Money cents={currentRentCents} />
      </p>
      {calculations.length > 0 ? (
        <div className="grid max-w-xl gap-1">
          <Label htmlFor={`${id}-calc`}>{t("calculation.label")}</Label>
          <select
            id={`${id}-calc`}
            name="calculationId"
            className={SELECT}
            defaultValue={calculations[0]?.id}
            aria-describedby={`${id}-ch`}
            onChange={(event) => {
              const chosen = calculations.find((one) => one.id === event.target.value);
              if (chosen) setRent(dollars(chosen.newRentCents));
            }}
          >
            {calculations.map((one) => (
              <option key={one.id} value={one.id}>
                {t("calculation.option", {
                  cycle: one.cycle,
                  date: formatCalendarDate(one.createdAt.slice(0, 10), locale),
                  rent: format.number(one.newRentCents / 100, { style: "currency", currency: "CAD" }),
                })}
              </option>
            ))}
            <option value="">{t("calculation.none")}</option>
          </select>
          <p id={`${id}-ch`} className="text-muted-foreground text-xs">
            {t("calculation.hint")}
          </p>
        </div>
      ) : null}
      <div className="grid items-start gap-3 sm:grid-cols-3">
        <div className="grid gap-1">
          <Label htmlFor={`${id}-date`}>{t("targetSendDate")}</Label>
          <RenewalSendDateField
            id={`${id}-date`}
            name="targetSendDate"
            defaultValue=""
            required
            calendarLabel={t("calendar")}
            todayLabel={t("today")}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${id}-rent`}>{t("newRent")}</Label>
          <Input
            id={`${id}-rent`}
            name="newRent"
            inputMode="decimal"
            placeholder="1 031,00"
            required
            value={rent}
            onChange={(event) => setRent(event.target.value)}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${id}-services`}>{t("servicesPart")}</Label>
          <Input id={`${id}-services`} name="servicesPart" inputMode="decimal" aria-describedby={`${id}-sh`} />
          <p id={`${id}-sh`} className="text-muted-foreground text-xs">
            {t("servicesPartHint")}
          </p>
        </div>
      </div>
      <p className="text-muted-foreground text-sm">
        {t("calculatorHint")}{" "}
        <Link href="/buildings" className="underline underline-offset-4">
          {t("calculatorLink")}
        </Link>
      </p>
      <label className="flex items-start gap-2 text-sm">
        <input className="mt-1 size-4" type="checkbox" name="acknowledgeLate" />
        <span>{t("acknowledgeLate")}</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input className="mt-1 size-4" type="checkbox" name="acknowledgeAboveCalculation" />
        <span>{t("acknowledgeAbove")}</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input className="mt-1 size-4" type="checkbox" name="acknowledgeDisclaimer" required />
        <span>{t("acknowledgeDisclaimer")}</span>
      </label>
    </NoticeForm>
  );
}

function RecipientSelect({ id, people }: { id: string; people: NoticeRecipient[] }) {
  const t = useTranslations("leases.renewalNotice");
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{t("tenant")}</Label>
      <select id={id} name="recipientId" className={SELECT} required>
        {people.map((one) => (
          <option key={one.personId} value={one.personId}>
            {one.legalName}
          </option>
        ))}
      </select>
    </div>
  );
}

function DeliveryForm({ notice, people }: { notice: ModificationNotice; people: NoticeRecipient[] }) {
  const t = useTranslations("leases.renewalNotice");
  const id = useId();
  return (
    <details className="rounded-lg border">
      <summary className="flex min-h-11 cursor-pointer items-center p-3 text-sm font-medium">
        {t("delivery.title")}
      </summary>
      <div className="grid gap-3 p-3 pt-0">
        <p className="text-muted-foreground text-sm">{t("delivery.hint")}</p>
        <NoticeForm label={t("delivery.record")} action={(form) => recordDeliveryAction(notice.id, form)}>
          <div className="grid items-start gap-3 sm:grid-cols-2">
            <RecipientSelect id={`${id}-who`} people={people} />
            <div className="grid gap-1">
              <Label htmlFor={`${id}-method`}>{t("delivery.method")}</Label>
              <select id={`${id}-method`} name="method" className={SELECT} required>
                {PROOF_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {t(`method.${method}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor={`${id}-ref`}>{t("delivery.reference")}</Label>
              <Input id={`${id}-ref`} name="reference" maxLength={120} required />
            </div>
            <div className="grid gap-1">
              <Label htmlFor={`${id}-date`}>{t("delivery.receivedOn")}</Label>
              <RenewalSendDateField
                id={`${id}-date`}
                name="date"
                defaultValue=""
                required
                calendarLabel={t("calendar")}
                todayLabel={t("today")}
              />
            </div>
            <div className="grid gap-1 sm:col-span-2">
              <Label htmlFor={`${id}-file`}>{t("delivery.proof")}</Label>
              <Input id={`${id}-file`} name="file" type="file" accept=".pdf,.png,.jpg,.jpeg" required />
            </div>
          </div>
        </NoticeForm>
      </div>
    </details>
  );
}

function PaperAnswerForm({ notice, people }: { notice: ModificationNotice; people: NoticeRecipient[] }) {
  const t = useTranslations("leases.renewalNotice");
  const id = useId();
  return (
    <details className="rounded-lg border">
      <summary className="flex min-h-11 cursor-pointer items-center p-3 text-sm font-medium">
        {t("paper.title")}
      </summary>
      <div className="grid gap-3 p-3 pt-0">
        <NoticeForm label={t("paper.record")} action={(form) => recordPaperAnswerAction(notice.id, form)}>
          <div className="grid items-start gap-3 sm:grid-cols-2">
            <RecipientSelect id={`${id}-who`} people={people} />
            <div className="grid gap-1">
              <Label htmlFor={`${id}-answer`}>{t("paper.answer")}</Label>
              <select id={`${id}-answer`} name="answer" className={SELECT} required>
                {ANSWERS.map((answer) => (
                  <option key={answer} value={answer}>
                    {t(`answer.${answer}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor={`${id}-date`}>{t("paper.answeredOn")}</Label>
              <RenewalSendDateField
                id={`${id}-date`}
                name="date"
                defaultValue=""
                required
                calendarLabel={t("calendar")}
                todayLabel={t("today")}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor={`${id}-file`}>{t("paper.scan")}</Label>
              <Input id={`${id}-file`} name="file" type="file" accept=".pdf,.png,.jpg,.jpeg" required />
            </div>
          </div>
        </NoticeForm>
      </div>
    </details>
  );
}

function Recipients({ notice }: { notice: ModificationNotice }) {
  const t = useTranslations("leases.renewalNotice");
  return (
    <ul className="grid gap-2 border-t pt-3 text-sm">
      {notice.recipients.map((one) => (
        <li key={one.personId} className="grid gap-1">
          <span className="font-medium">{one.legalName}</span>
          <span className="text-muted-foreground">
            {one.receivedOn ? (
              <>
                {t("receivedOn")} <Day day={one.receivedOn} />
                {one.deliveryMethod ? ` · ${t(`method.${one.deliveryMethod}`)}` : null}
                {one.replyDeadline ? (
                  <>
                    {" · "}
                    {t("replyBy")} <Day day={one.replyDeadline} />
                  </>
                ) : null}
              </>
            ) : (
              t("notReceived")
            )}
          </span>
          {one.answer ? (
            <span>
              {t(`answer.${one.answer}`)}
              {one.answeredOn ? (
                <>
                  {" · "}
                  <Day day={one.answeredOn} />
                </>
              ) : null}
            </span>
          ) : null}
          {one.answerDocumentId ? <Download documentId={one.answerDocumentId} label={t("downloadAnswer")} /> : null}
        </li>
      ))}
    </ul>
  );
}

function NoticeView({ notice }: { notice: ModificationNotice }) {
  const t = useTranslations("leases.renewalNotice");
  const percent = increasePercent(notice.increaseCents, notice.currentRentCents);
  const receipts = awaitingReceipt(notice);
  const answers = awaitingAnswer(notice);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-medium">{notice.number}</span>
        <Badge variant={notice.state === "DRAFT" ? "outline" : "secondary"}>{t(`state.${notice.state}`)}</Badge>
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">{t("newRent")}</dt>
          <dd>
            <Money cents={notice.newRentCents} /> ({t("increase")} <Money cents={notice.increaseCents} />
            {percent ? ` · ${percent} %` : null})
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t("effective")}</dt>
          <dd>
            <Day day={notice.renewalEffectiveDate} />
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t("targetSendDate")}</dt>
          <dd>
            <Day day={notice.targetSendDate} />
          </dd>
        </div>
        {notice.replyDeadline ? (
          <div>
            <dt className="text-muted-foreground">{t("replyDeadline")}</dt>
            <dd>
              <Day day={notice.replyDeadline} />
            </dd>
          </div>
        ) : null}
      </dl>
      {notice.windowStatus === "LATE_RENEWED_AS_IS" ? <Callout tone="warning">{t("late")}</Callout> : null}
      {notice.aboveCalculation ? <Callout tone="warning">{t("above")}</Callout> : null}
      {notice.outcome ? (
        <Callout
          tone={notice.outcome === "REFUSED" || notice.outcome === "CONFLICTING_ANSWERS" ? "warning" : undefined}
        >
          <p>{t(`outcome.${notice.outcome}`)}</p>
          {notice.talApplicationDeadline ? (
            <p>
              {t("talDeadline")} <Day day={notice.talApplicationDeadline} />
            </p>
          ) : null}
        </Callout>
      ) : (
        <p role="status" className="text-sm">
          {t(`next.${notice.state}`)}
        </p>
      )}
      <div className="flex flex-wrap items-start gap-3">
        {notice.state === "DRAFT" ? (
          <ActionButton label={t("sign")} action={() => signNoticeAction(notice.id)} />
        ) : null}
        {notice.state === "SIGNING" && notice.signingRequestId ? (
          <Button asChild>
            <Link href={`/sign/${notice.signingRequestId}` as `/${string}`}>{t("signNow")}</Link>
          </Button>
        ) : null}
        {notice.state === "SIGNED" ? (
          <ActionButton label={t("send")} action={() => sendNoticeAction(notice.id)} />
        ) : null}
        <Download documentId={notice.documentId} label={t("download")} />
        {canWithdraw(notice) ? (
          <ActionButton label={t("withdraw")} variant="outline" action={() => withdrawNoticeAction(notice.id)} />
        ) : null}
      </div>
      {notice.sentAt ? <Recipients notice={notice} /> : null}
      {receipts.length ? <DeliveryForm notice={notice} people={receipts} /> : null}
      {answers.length ? <PaperAnswerForm notice={notice} people={answers} /> : null}
      <p className="text-muted-foreground text-xs">{t("source", { version: notice.packVersion })}</p>
    </div>
  );
}

/**
 * FR-REN-04: the notice of modification of the lease, in the lease's money section (no menu of its own). Prepare,
 * sign, send, prove receipt, record a paper answer, and see how it ended. The core decides every date and outcome.
 */
export function RenewalNoticePanel({
  leaseId,
  currentRentCents,
  notices,
  calculations = [],
}: {
  leaseId: string;
  currentRentCents: number;
  notices: ModificationNotice[];
  calculations?: CalculationChoice[];
}) {
  const t = useTranslations("leases.renewalNotice");
  const notice = currentNotice(notices);
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <LegalDisclaimer variant="draft" />
        {notice ? <NoticeView notice={notice} /> : null}
        {canPrepare(notices) ? (
          <PrepareForm leaseId={leaseId} currentRentCents={currentRentCents} calculations={calculations} />
        ) : null}
      </CardContent>
    </Card>
  );
}
