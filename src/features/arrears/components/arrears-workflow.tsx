"use client";

import { type ReactNode, useId, useRef, useState, useTransition } from "react";

import { useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { ConfirmAction } from "@/components/feedback/confirm-action";
import { LegalDisclaimer } from "@/components/legal/legal-disclaimer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { downloadAction } from "@/features/portfolio/server/documents.actions";
import { Day, Money } from "@/features/rent-payments/components/shared";
import { Link, useRouter } from "@/i18n/navigation";

import type { ArrearsEscalation, ArrearsOutcome, SavedDraft } from "../schemas/arrears.schema";
import {
  emailArrearsDemandAction,
  openArrearsDemandAction,
  recordEscalationDeliveryAction,
  requestEscalationSigningAction,
} from "../server/arrears.actions";

type Kind = "plan" | "demand";
type WorkflowDocument = NonNullable<ArrearsEscalation["formalDemand"]>;

function WorkflowForm({
  children,
  label,
  action,
  confirmation,
}: {
  children: ReactNode;
  label: string;
  action: (form: FormData) => Promise<ArrearsOutcome>;
  confirmation?: { title: string; description: ReactNode; confirmLabel: string };
}) {
  const t = useTranslations("payments.arrears.workflow");
  const [pending, run] = useTransition();
  const [message, setMessage] = useState<string>();
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  return (
    <form
      ref={formRef}
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        // The external-action form must only proceed through its explicit confirmation trigger.
        if (confirmation) return;
        const form = new FormData(event.currentTarget);
        setMessage(undefined);
        run(async () => {
          try {
            const result = await action(form);
            if (result.status === "done") router.refresh();
            else setMessage(result.status === "refused" ? (result.message ?? t("error")) : t("error"));
          } catch {
            setMessage(t("error"));
          }
        });
      }}
    >
      <fieldset disabled={pending} className="grid gap-3">
        {children}
        {confirmation ? (
          <ConfirmAction
            trigger={
              <Button
                className="justify-self-start"
                pending={pending}
                type="button"
                onClick={(event) => {
                  if (!formRef.current?.reportValidity()) event.preventDefault();
                }}
              >
                {label}
              </Button>
            }
            title={confirmation.title}
            description={confirmation.description}
            confirmLabel={confirmation.confirmLabel}
            onConfirm={() => {
              if (!formRef.current) return;
              const form = new FormData(formRef.current);
              setMessage(undefined);
              run(async () => {
                try {
                  const result = await action(form);
                  if (result.status === "done") router.refresh();
                  else setMessage(result.status === "refused" ? (result.message ?? t("error")) : t("error"));
                } catch {
                  setMessage(t("error"));
                }
              });
            }}
          />
        ) : (
          <Button className="justify-self-start" pending={pending} type="submit">
            {label}
          </Button>
        )}
      </fieldset>
      {message ? (
        <Callout tone="danger" role="alert">
          {message}
        </Callout>
      ) : null}
    </form>
  );
}

export function StartEscalation({ caseId, kind, draft }: { caseId: string; kind: Kind; draft: SavedDraft }) {
  const t = useTranslations("payments.arrears.workflow");
  const id = useId();
  return (
    <WorkflowForm
      label={t(kind === "plan" ? "startPlan" : "startDemand")}
      action={(form) => requestEscalationSigningAction(caseId, kind, draft, form)}
    >
      {kind === "demand" ? (
        <div className="grid gap-1">
          <Label htmlFor={id}>{t("responseDays")}</Label>
          <Input id={id} name="responseDays" type="number" min={5} defaultValue={10} required />
        </div>
      ) : null}
      <label className="flex items-start gap-2">
        <input className="mt-1" type="checkbox" name="acknowledge" required />
        <span>{t("acknowledge")}</span>
      </label>
    </WorkflowForm>
  );
}

function EmailDemandForm({
  caseId,
  document,
  names,
}: {
  caseId: string;
  document: WorkflowDocument;
  names: NonNullable<ArrearsEscalation["recipientNames"]>;
}) {
  const t = useTranslations("payments.arrears.workflow");
  const id = useId();
  const [recipient, setRecipient] = useState(document.recipients[0] ?? "");
  return (
    <WorkflowForm
      label={t("sendEmail")}
      action={(form) => emailArrearsDemandAction(caseId, form)}
      confirmation={{
        title: t("emailConfirmTitle"),
        description: (
          <>
            <p>{t("emailConfirmBody")}</p>
            <p className="font-medium">{names[recipient] ?? t("emailRecipient")}</p>
          </>
        ),
        confirmLabel: t("sendEmail"),
      }}
    >
      <div className="grid gap-1">
        <Label htmlFor={id}>{t("emailRecipient")}</Label>
        <select
          id={id}
          name="recipientId"
          value={recipient}
          onChange={(event) => setRecipient(event.currentTarget.value)}
          className="bg-background h-(--control-height) rounded-md border px-2"
          required
        >
          {document.recipients.map((person, index) => (
            <option key={person} value={person}>
              {names[person] ?? t("recipientNumber", { number: index + 1 })}
            </option>
          ))}
        </select>
      </div>
    </WorkflowForm>
  );
}

export function TenantDemandDownload({ leaseId, caseId }: { leaseId: string; caseId: string }) {
  const t = useTranslations("payments.arrears.workflow");
  const [pending, run] = useTransition();
  const [failed, setFailed] = useState(false);
  const [link, setLink] = useState<string>();
  const [confirmed, setConfirmed] = useState(false);

  function access(confirmReceipt: boolean) {
    run(async () => {
      setFailed(false);
      try {
        const url = await openArrearsDemandAction(leaseId, caseId, confirmReceipt);
        if (!url) {
          setFailed(true);
          return;
        }
        setLink(url);
        if (confirmReceipt) setConfirmed(true);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("tenantDemand")}</CardTitle>
      </CardHeader>
      <CardContent className="grid justify-items-start gap-3">
        <p>{t("openingRecorded")}</p>
        <Button type="button" pending={pending && !link} onClick={() => access(false)}>
          {t("prepareDownload")}
        </Button>
        {link ? (
          <>
            <a href={link} target="_blank" rel="noreferrer" className="text-sm underline">
              {t("download")}
            </a>
            {confirmed ? (
              <p role="status">{t("emailOpened")}</p>
            ) : (
              <Button type="button" variant="outline" pending={pending} onClick={() => access(true)}>
                {t("confirmReceipt")}
              </Button>
            )}
          </>
        ) : null}
        {failed ? (
          <Callout tone="danger" role="alert">
            {t("openFailed")}
          </Callout>
        ) : null}
      </CardContent>
    </Card>
  );
}

function DeliveryForm({
  caseId,
  document,
  names,
}: {
  caseId: string;
  document: WorkflowDocument;
  names: NonNullable<ArrearsEscalation["recipientNames"]>;
}) {
  const t = useTranslations("payments.arrears.workflow");
  const id = useId();
  return (
    <WorkflowForm label={t("record")} action={(form) => recordEscalationDeliveryAction(caseId, form)}>
      <div className="grid items-start gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <Label htmlFor={`${id}-recipient`}>{t("recipient")}</Label>
          <select
            id={`${id}-recipient`}
            name="recipientId"
            className="bg-background h-(--control-height) rounded-md border px-2"
            required
          >
            {document.recipients.map((person, index) => (
              <option key={person} value={person}>
                {names[person] ?? t("recipientNumber", { number: index + 1 })}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${id}-method`}>{t("method")}</Label>
          <select
            id={`${id}-method`}
            name="method"
            className="bg-background h-(--control-height) rounded-md border px-2"
            required
          >
            <option value="REGISTERED_MAIL">{t("REGISTERED_MAIL")}</option>
            <option value="BAILIFF">{t("BAILIFF")}</option>
          </select>
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${id}-reference`}>{t("reference")}</Label>
          <Input id={`${id}-reference`} name="reference" maxLength={120} required />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${id}-date`}>{t("deliveredOn")}</Label>
          <Input id={`${id}-date`} name="deliveredOn" type="date" required />
        </div>
        <div className="grid gap-1 sm:col-span-2">
          <Label htmlFor={`${id}-proof`}>{t("proof")}</Label>
          <Input id={`${id}-proof`} name="file" type="file" accept=".pdf,.png,.jpg,.jpeg" required />
        </div>
      </div>
    </WorkflowForm>
  );
}

function DocumentDownload({ documentId, label }: { documentId: string; label: string }) {
  const t = useTranslations("payments.arrears.workflow");
  const [pending, run] = useTransition();
  const [error, setError] = useState(false);
  return (
    <div className="grid justify-items-start gap-2">
      <Button
        variant="outline"
        pending={pending}
        type="button"
        onClick={() =>
          run(async () => {
            setError(false);
            try {
              const result = await downloadAction(documentId);
              if (result.status === "link") window.location.assign(result.url);
              else setError(true);
            } catch {
              setError(true);
            }
          })
        }
      >
        {label}
      </Button>
      {error ? (
        <Callout tone="danger" role="alert">
          {t("error")}
        </Callout>
      ) : null}
    </div>
  );
}

function EmailDeliveryHistory({
  deliveries,
  names,
}: {
  deliveries: NonNullable<ArrearsEscalation["emailDeliveries"]>;
  names: NonNullable<ArrearsEscalation["recipientNames"]>;
}) {
  const t = useTranslations("payments.arrears.workflow");
  const format = new Intl.DateTimeFormat(useLocale(), { dateStyle: "medium", timeStyle: "long", timeZone: "UTC" });
  return (
    <ul className="grid gap-2 border-t pt-3">
      {deliveries.map((mail) => {
        let status: "emailUnavailable" | "emailOpened" | "emailAccepted" | "emailQueued" = "emailUnavailable";
        if (mail.confirmedAt) status = "emailOpened";
        else if (["SENT", "DELIVERED"].includes(mail.status)) status = "emailAccepted";
        else if (mail.status === "QUEUED") status = "emailQueued";
        const milestones = [
          ["emailQueuedAt", mail.queuedAt],
          ["emailAccepted", mail.acceptedAt],
          ["emailOpened", mail.confirmedAt],
        ] as const;
        return (
          <li className="text-sm" key={mail.recipientId}>
            <p>
              {names[mail.recipientId] ?? t("recipient")} · {t(status)}
            </p>
            <ul className="text-muted-foreground mt-1 grid gap-1 text-xs">
              {milestones.map(([label, instant]) =>
                instant ? (
                  <li key={label}>
                    {t(label)} · <time dateTime={instant}>{format.format(new Date(instant))}</time>
                  </li>
                ) : null,
              )}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

export function ArrearsWorkflow({
  caseId,
  kind,
  workflow,
  document,
}: {
  caseId: string;
  kind: Kind;
  workflow: ArrearsEscalation;
  document: WorkflowDocument;
}) {
  const t = useTranslations("payments.arrears.workflow");
  const locale = useLocale();
  const tal = locale.startsWith("fr")
    ? "https://www.tal.gouv.qc.ca/fr/votre-demande-en-ligne/depot-d-une-demande-au-tribunal"
    : "https://www.tal.gouv.qc.ca/en/filing-an-application/procedures-for-filing-an-application";
  const names = workflow.recipientNames ?? {};
  const planProgress = kind === "plan" ? document.paymentPlanProgress : undefined;
  const canDeliver = kind === "demand" && ["SIGNED", "DELIVERED", "DEADLINE_PASSED"].includes(document.status);
  const canDownload = canDeliver || document.status === "ACTIVE" || document.status === "CLOSED";
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("progress")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <LegalDisclaimer variant="draft" />
        {planProgress ? null : <p role="status">{t(`status.${document.status}`)}</p>}
        {planProgress ? (
          <section className="grid gap-2 border-t pt-3" aria-label={t("planProgress")}>
            <h3 className="font-medium">{t("planProgress")}</h3>
            <p role="status">{t(`planStatus.${planProgress.status}`)}</p>
            <p>
              {t("paidBeyondRent")} · <Money cents={planProgress.paidBeyondRegularRentCents} />
            </p>
            <ol className="grid gap-2">
              {planProgress.instalments.map((instalment, index) => (
                <li key={instalment.dueOn} className="text-sm">
                  {t("instalmentNumber", { number: index + 1 })} · <Day day={instalment.dueOn} /> ·{" "}
                  <Money cents={instalment.amountCents} /> · {t(`instalmentStatus.${instalment.status}`)}
                </li>
              ))}
            </ol>
          </section>
        ) : null}
        {document.status === "AWAITING_SIGNATURES" ? (
          <Link href={`/sign/${document.requestId}`} className="text-sm underline">
            {t("sign")}
          </Link>
        ) : null}
        {canDownload ? <DocumentDownload documentId={document.documentId} label={t("download")} /> : null}
        {kind === "demand" && document.deadline ? (
          <p>
            {t("deadline")} <Day day={document.deadline} />
          </p>
        ) : null}
        {document.status === "DEADLINE_PASSED" ? (
          <a href={tal} className="text-sm underline">
            {t("talServices")}
          </a>
        ) : null}
        {canDeliver ? (
          <div className="grid gap-4">
            <EmailDemandForm caseId={caseId} document={document} names={names} />
            <DeliveryForm caseId={caseId} document={document} names={names} />
          </div>
        ) : null}
        {kind === "demand" && workflow.emailDeliveries?.length ? (
          <EmailDeliveryHistory deliveries={workflow.emailDeliveries} names={names} />
        ) : null}
        {kind === "demand" && workflow.deliveries.length ? (
          <ul className="grid gap-3 border-t pt-3">
            {workflow.deliveries.map((delivery) => (
              <li key={`${delivery.recipientId}-${delivery.method}-${delivery.reference}`} className="grid gap-2">
                <p className="text-sm">
                  {names[delivery.recipientId] ?? t("recipient")} · {t(delivery.method)} ·{" "}
                  <Day day={delivery.deliveredOn} />
                  <span className="block">{delivery.reference}</span>
                </p>
                {delivery.method === "ESCALIA_EMAIL" ? null : (
                  <DocumentDownload documentId={delivery.documentId} label={t("downloadProof")} />
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}
