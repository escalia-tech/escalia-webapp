"use client";

import { useEffect, useId, useState, useTransition } from "react";

import { useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { ConfirmAction } from "@/components/feedback/confirm-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { downloadAction } from "@/features/portfolio/server/documents.actions";
import { useRouter } from "@/i18n/navigation";
import { formatCalendarDate, formatPropertyInstant } from "@/lib/dates";

import type { Lease } from "../schemas/leases.schema";
import type { Copy, LeaseSigning } from "../schemas/signing.schema";
import { recordHandDeliveryAction, sendForSignatureAction, withdrawSigningAction } from "../server/signing.actions";
import type { SigningOutcome } from "../server/signing.service";

function CopyLine({
  leaseId,
  copy,
  timeZone,
  businessDate,
  onDone,
}: {
  leaseId: string;
  copy: Copy;
  timeZone?: string;
  businessDate?: string;
  onDone: (outcome: SigningOutcome) => void;
}) {
  const t = useTranslations("leases.signing");
  const locale = useLocale();
  const [pending, start] = useTransition();
  const field = useId();
  let status = t("copyPending");
  if (copy.manualDeliveryDate) {
    status = t("copyHand", { date: formatCalendarDate(copy.manualDeliveryDate, locale) });
  } else if (copy.deliveredAt) {
    status = t("copyDone", { date: formatPropertyInstant(copy.deliveredAt, locale, timeZone) });
  }
  return (
    <li className="grid gap-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{copy.name}</span>
        <span className="text-muted-foreground">{t("copyDue", { date: formatCalendarDate(copy.dueBy, locale) })}</span>
      </div>
      <div>{status}</div>
      {copy.channel !== "HAND" ? (
        <form
          className="flex flex-wrap items-center gap-2"
          action={(form) => start(async () => onDone(await recordHandDeliveryAction(leaseId, copy.personId, form)))}
        >
          <label htmlFor={field} className="text-xs">
            {t("handLabel")}
          </label>
          <Input id={field} name="date" type="date" required max={businessDate} />
          <Button type="submit" variant="outline" disabled={pending}>
            {t("hand")}
          </Button>
        </form>
      ) : null}
    </li>
  );
}

/** FR-LEASE-04: send the lease for signature, follow the signers, withdraw, and record a copy handed over. */
export function SigningPanel({ lease, signing: view }: { lease: Lease; signing: LeaseSigning }) {
  const t = useTranslations("leases");
  const locale = useLocale();
  const router = useRouter();
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | undefined>();
  const [pending, start] = useTransition();
  const open = view.state === "OPEN";
  const sealed = view.state === "COMPLETED" && Boolean(view.finalSha256);
  const allSigned = view.signers.length > 0 && view.signers.every((signer) => signer.state === "SIGNED");
  const expectedCopies = view.signers.filter((signer) => signer.role !== "LANDLORD");
  const copiesReady = expectedCopies.every((signer) =>
    view.copies.some((copy) => copy.personId === signer.personId && (copy.deliveredAt || copy.manualDeliveryDate)),
  );
  const watching = open || (view.state === "COMPLETED" && (!sealed || !copiesReady));
  const canSend = lease.status === "READY" && !open;
  let milestone = view.sent && view.state ? t(`signing.state.${view.state}`) : undefined;
  if (sealed) milestone = t("signing.sealed");
  else if (allSigned && watching) milestone = t("signing.finalizing");

  useEffect(() => {
    if (!watching) return;
    let remaining = 15;
    function refresh() {
      if (document.visibilityState !== "visible" || remaining === 0) return;
      remaining -= 1;
      router.refresh();
    }
    function onFocus() {
      remaining = 15;
      refresh();
    }
    const timer = window.setInterval(refresh, 4000);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [router, watching]);
  const finish = (done: string) => (outcome: SigningOutcome) => {
    if (outcome.status === "done") {
      router.refresh();
      setMessage({ tone: "success", text: done });
    } else if (outcome.status === "refused") {
      setMessage({
        tone: "danger",
        text: outcome.reason ? t(`refusals.${outcome.reason}`) : (outcome.message ?? t("refused")),
      });
    } else {
      setMessage({ tone: "danger", text: t(outcome.reason === "date" ? "refusals.deliveryDate" : "invalid.id") });
    }
  };
  const date = (value: string) => formatPropertyInstant(value, locale, view.propertyTimeZone);
  const { finalDocumentId, finalVersion } = view;
  const download = (documentId: string, version: number) => {
    start(async () => {
      try {
        const outcome = await downloadAction(documentId, version);
        if (outcome.status === "link") {
          window.location.assign(outcome.url);
          return;
        }
      } catch {
        // The authenticated document action may fail independently of sealing.
      }
      setMessage({ tone: "danger", text: t("signing.downloadFailed") });
    });
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("signing.title")}</CardTitle>
        <CardDescription>{t("signing.description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <div aria-live="polite">{message ? <Callout tone={message.tone}>{message.text}</Callout> : null}</div>
        {!view.sent ? <p className="text-muted-foreground">{t("signing.none")}</p> : null}
        <div role="status" className="grid gap-1">
          {milestone ? <p className="font-medium">{milestone}</p> : null}
          {sealed && expectedCopies.length > 0 ? (
            <p>{t(copiesReady ? "signing.copiesReady" : "signing.copiesPreparing")}</p>
          ) : null}
        </div>
        {sealed && finalDocumentId && finalVersion ? (
          <div>
            <Button type="button" disabled={pending} onClick={() => download(finalDocumentId, finalVersion)}>
              {t("signing.download")}
            </Button>
          </div>
        ) : null}
        {view.sentAt && view.expiresAt ? (
          <p className="text-muted-foreground">
            {t("signing.sentAt", { date: date(view.sentAt), until: date(view.expiresAt) })}
          </p>
        ) : null}
        <ul className="grid gap-2">
          {view.signers.map((signer) => (
            <li key={signer.personId} className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">
                {signer.name} <span className="text-muted-foreground font-normal">({t(`roles.${signer.role}`)})</span>
              </span>
              <span>
                {t(`signing.signerState.${signer.state}`)}
                {signer.signedAt ? ` · ${date(signer.signedAt)}` : ""}
              </span>
            </li>
          ))}
        </ul>
        {view.documentSha256 || view.finalSha256 ? (
          <details>
            <summary className="cursor-pointer">{t("signing.documentDetails")}</summary>
            {view.documentSha256 ? (
              <p className="text-muted-foreground font-mono text-xs break-all">
                {t("signing.hash", { hash: view.documentSha256 })}
              </p>
            ) : null}
            {view.finalSha256 ? (
              <p className="text-muted-foreground font-mono text-xs break-all">
                {t("signing.finalHash", { hash: view.finalSha256 })}
              </p>
            ) : null}
          </details>
        ) : null}
        {view.copies.length > 0 ? (
          <section className="grid gap-2">
            <h3 className="font-medium">{t("signing.copies")}</h3>
            <ul className="grid gap-3">
              {view.copies.map((copy) => (
                <CopyLine
                  key={copy.personId}
                  leaseId={lease.id}
                  copy={copy}
                  timeZone={view.propertyTimeZone}
                  businessDate={view.businessDate}
                  onDone={finish(t("signing.handDone"))}
                />
              ))}
            </ul>
          </section>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {canSend ? (
            <ConfirmAction
              trigger={
                <Button type="button" disabled={pending}>
                  {view.sent ? t("signing.resend") : t("signing.send")}
                </Button>
              }
              title={t(view.sent ? "signing.sendConfirm.resendTitle" : "signing.sendConfirm.title")}
              description={
                <>
                  <span>{t("signing.sendConfirm.description")}</span>
                  {view.signers.length > 0 ? (
                    <span>
                      {t("signing.sendConfirm.signers", { names: view.signers.map((one) => one.name).join(", ") })}
                    </span>
                  ) : null}
                </>
              }
              confirmLabel={view.sent ? t("signing.resend") : t("signing.send")}
              onConfirm={() => start(async () => finish(t("signing.sentOk"))(await sendForSignatureAction(lease.id)))}
            />
          ) : null}
          {watching ? (
            <Button type="button" variant="outline" onClick={() => router.refresh()}>
              {t("signing.refresh")}
            </Button>
          ) : null}
          {open && !allSigned ? (
            <ConfirmAction
              trigger={
                <Button type="button" variant="outline" disabled={pending}>
                  {t("signing.withdraw")}
                </Button>
              }
              title={t("signing.withdrawConfirm.title")}
              description={t("signing.withdrawConfirm.description")}
              confirmLabel={t("signing.withdraw")}
              destructive
              onConfirm={() => start(async () => finish(t("signing.withdrawn"))(await withdrawSigningAction(lease.id)))}
            />
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
