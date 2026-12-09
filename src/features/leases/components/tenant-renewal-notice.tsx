"use client";

import { useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { LegalDisclaimer } from "@/components/legal/legal-disclaimer";
import { RightsLink } from "@/components/legal/rights-link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { downloadAction } from "@/features/portfolio/server/documents.actions";
import { Day, Money } from "@/features/rent-payments/components/shared";
import { Link, useRouter } from "@/i18n/navigation";

import { ANSWERS, type NoticeAnswer, type TenantNotice } from "../schemas/renewal-notices.schema";
import { answerNoticeAction, confirmNoticeReceiptAction } from "../server/renewal-notices.actions";

function OpenNotice({ notice }: { notice: TenantNotice }) {
  const t = useTranslations("leases.tenantRenewalNotice");
  const [pending, run] = useTransition();
  const [failed, setFailed] = useState(false);
  const router = useRouter();
  return (
    <div className="grid justify-items-start gap-3">
      <p>{t("waiting", { landlord: notice.landlordName })}</p>
      <p className="text-muted-foreground text-sm">{t("openHint")}</p>
      <Button
        type="button"
        pending={pending}
        onClick={() =>
          run(async () => {
            setFailed(false);
            try {
              if (await confirmNoticeReceiptAction(notice.leaseId, notice.id)) router.refresh();
              else setFailed(true);
            } catch {
              setFailed(true);
            }
          })
        }
      >
        {t("open")}
      </Button>
      {failed ? (
        <Callout tone="danger" role="alert">
          {t("error")}
        </Callout>
      ) : null}
    </div>
  );
}

function DownloadNotice({ documentId }: { documentId: string }) {
  const t = useTranslations("leases.tenantRenewalNotice");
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
        {t("download")}
      </Button>
      {failed ? (
        <Callout tone="danger" role="alert">
          {t("error")}
        </Callout>
      ) : null}
    </div>
  );
}

function AnswerForm({ notice }: { notice: TenantNotice }) {
  const t = useTranslations("leases.tenantRenewalNotice");
  const [pending, run] = useTransition();
  const [choice, setChoice] = useState<NoticeAnswer>();
  const [message, setMessage] = useState<string>();
  const router = useRouter();
  return (
    <form
      className="grid gap-3 border-t pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        const answer = String(new FormData(event.currentTarget).get("answer") ?? "");
        setMessage(undefined);
        run(async () => {
          try {
            const result = await answerNoticeAction(notice.leaseId, notice.id, answer);
            if (result.status === "done") {
              if (result.signHere) router.push(result.signHere as `/${string}`);
              else router.refresh();
            } else setMessage(result.message ?? t("error"));
          } catch {
            setMessage(t("error"));
          }
        });
      }}
    >
      <fieldset disabled={pending} className="grid gap-3">
        <legend className="mb-2 font-medium">{t("answerTitle")}</legend>
        {ANSWERS.map((answer) => (
          <label key={answer} className="flex min-h-11 items-start gap-3 rounded-lg border p-3">
            <input
              className="mt-1 size-4"
              type="radio"
              name="answer"
              value={answer}
              required
              checked={choice === answer}
              onChange={() => setChoice(answer)}
            />
            <span className="grid gap-1">
              <span className="font-medium">{t(`answer.${answer}`)}</span>
              <span className="text-muted-foreground text-sm">{t(`answerHint.${answer}`)}</span>
            </span>
          </label>
        ))}
        <p className="text-muted-foreground text-sm">{t("silence")}</p>
        <Button className="justify-self-start" type="submit" pending={pending} disabled={!choice}>
          {t("answerSubmit")}
        </Button>
      </fieldset>
      {message ? (
        <Callout tone="danger" role="alert">
          {message}
        </Callout>
      ) : null}
    </form>
  );
}

/**
 * FR-REN-04: the tenant's notice of modification of the lease. Opening it is the receipt; the tenant then accepts,
 * refuses or announces leaving, and signs the reply. Every date comes from the core.
 */
export function TenantRenewalNotice({ notice }: { notice: TenantNotice }) {
  const t = useTranslations("leases.tenantRenewalNotice");
  const answered = notice.answer ?? notice.pendingAnswer;
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{t("title", { number: notice.number })}</CardTitle>
        <CardDescription>{notice.unitAddress}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <LegalDisclaimer variant="information" />
        {notice.withdrawn ? <Callout tone="warning">{t("withdrawn")}</Callout> : null}
        {!notice.withdrawn && !notice.receiptConfirmed ? <OpenNotice notice={notice} /> : null}
        {!notice.withdrawn && notice.receiptConfirmed ? (
          <>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">{t("from")}</dt>
                <dd>{notice.landlordName}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t("effective")}</dt>
                <dd>
                  <Day day={notice.renewalEffectiveDate} />
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t("currentRent")}</dt>
                <dd>
                  <Money cents={notice.currentRentCents} />
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t("newRent")}</dt>
                <dd>
                  <Money cents={notice.newRentCents} /> (+
                  <Money cents={notice.increaseCents} />
                  {notice.increasePercentage ? ` · ${notice.increasePercentage} %` : null})
                </dd>
              </div>
              {notice.servicesPartIncreaseCents ? (
                <div>
                  <dt className="text-muted-foreground">{t("servicesPart")}</dt>
                  <dd>
                    <Money cents={notice.servicesPartIncreaseCents} />
                  </dd>
                </div>
              ) : null}
              {notice.receivedOn ? (
                <div>
                  <dt className="text-muted-foreground">{t("receivedOn")}</dt>
                  <dd>
                    <Day day={notice.receivedOn} />
                  </dd>
                </div>
              ) : null}
              {notice.replyDeadline ? (
                <div>
                  <dt className="text-muted-foreground">{t("replyBy")}</dt>
                  <dd className="font-medium">
                    <Day day={notice.replyDeadline} />
                  </dd>
                </div>
              ) : null}
            </dl>
            {notice.receivedOn ? <p className="text-muted-foreground text-sm">{t("receivedRule")}</p> : null}
            <DownloadNotice documentId={notice.documentId} />
            {notice.answer ? (
              <p role="status">
                {t("answered", { answer: t(`answer.${notice.answer}`) })}
                {notice.answeredOn ? (
                  <>
                    {" · "}
                    <Day day={notice.answeredOn} />
                  </>
                ) : null}
              </p>
            ) : null}
            {!notice.answer && notice.pendingAnswer ? (
              <div className="grid justify-items-start gap-2">
                <p role="status">{t("pending", { answer: t(`answer.${notice.pendingAnswer}`) })}</p>
                {notice.answerSigningRequestId ? (
                  <Button asChild>
                    <Link href={`/sign/${notice.answerSigningRequestId}` as `/${string}`}>{t("signAnswer")}</Link>
                  </Button>
                ) : null}
              </div>
            ) : null}
            {answered ? null : <AnswerForm notice={notice} />}
            <RightsLink article="tenant-rent-increase" />
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
