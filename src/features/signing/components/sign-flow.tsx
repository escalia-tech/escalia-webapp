"use client";

import { useEffect, useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { DownloadIcon, ExternalLinkIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { CONTROL } from "@/components/forms/control";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import type { RefusalKey, SignerView, Who } from "../schemas/signing.schema";
import { signerRole } from "../schemas/signing.schema";
import {
  consentAction,
  declineAction,
  preferPaperAction,
  sendCodeAction,
  signAction,
  verifyCodeAction,
} from "../server/signing.actions";
import type { CodeOutcome, Outcome } from "../server/signing.service";
import { DrawingPad } from "./drawing-pad";

type Notice = { tone: "danger" | "success" | "info"; text: string };

function documentUrl(who: Who): string {
  const query = who.kind === "session" ? `requestId=${who.requestId}` : `token=${who.token}`;
  return `/api/bff/signing/document?${query}`;
}

/**
 * FR-DOC-02: read the document, accept to sign electronically (BR-3), prove who you are with a code when the purpose
 * asks (BR-2), then sign with a typed name and, if you like, a drawing (BR-4). Declining and preferring paper are
 * always there (BR-9).
 */
/** The code comes first when the link needs one, then the consent, then the signature. */
function stepOf(needsCode: boolean, consented: boolean): "code" | "consent" | "sign" {
  if (needsCode) return "code";
  return consented ? "sign" : "consent";
}

export function SignFlow({ who, view }: { who: Who; view: SignerView }) {
  const t = useTranslations("signing");
  const roleOf = (role: string) => {
    const known = signerRole(role);
    return known ? t(`roles.${known}`) : role;
  };
  const format = useFormatter();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState<Notice | undefined>();
  const [variation, setVariation] = useState(false);
  const [drawing, setDrawing] = useState("");
  const [declining, setDeclining] = useState(false);
  const [read, setRead] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // FR-LEASE-04 §7: after a code is sent, "Renvoyer" waits a minute and says how long.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((left) => left - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const open = view.state === "OPEN" && view.signerState === "INVITED";
  const needsCode = view.authLevel !== "SESSION" && !view.verified;
  const step = stepOf(needsCode, view.consented);

  function explain(outcome: Outcome | CodeOutcome): boolean {
    if (outcome.status === "refused") {
      const key: RefusalKey | undefined = outcome.reason;
      if (key === "nameVariation") setVariation(true);
      setNotice({ tone: "danger", text: key ? t(`refusals.${key}`) : (outcome.message ?? t("refused")) });
      return false;
    }
    if (outcome.status === "invalid") {
      setNotice({ tone: "danger", text: t(`invalid.${outcome.reason}`) });
      return false;
    }
    return true;
  }

  function run(task: () => Promise<Outcome | CodeOutcome>, success?: string, then?: () => void) {
    start(async () => {
      const outcome = await task();
      if (explain(outcome)) {
        setNotice(success ? { tone: "success", text: success } : undefined);
        then?.();
        router.refresh();
      }
    });
  }

  if (view.state !== "OPEN") {
    return <Callout tone="info">{t(`state.${view.state}`)}</Callout>;
  }
  if (view.signerState === "SIGNED") return <Callout tone="success">{t("state.signed")}</Callout>;
  if (view.signerState === "DECLINED") return <Callout tone="info">{t("state.declined")}</Callout>;
  if (view.signerState === "WAITING") return <Callout tone="info">{t("state.waiting")}</Callout>;

  const steps: Array<"code" | "consent" | "sign"> =
    view.authLevel === "SESSION" ? ["consent", "sign"] : ["code", "consent", "sign"];
  const at = steps.indexOf(step);

  return (
    <div className="grid max-w-3xl gap-4">
      <ol aria-label={t("steps.label")} className="flex flex-wrap items-center gap-2 text-sm">
        {steps.map((one, index) => (
          <li
            key={one}
            aria-current={one === step ? "step" : undefined}
            className={`flex items-center gap-2 rounded-full border px-3 py-1 ${
              one === step ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground"
            }`}
          >
            <span aria-hidden>{index < at ? "✓" : index + 1}</span>
            {t(`steps.${one}`)}
            {index < at ? <span className="sr-only">{t("steps.done")}</span> : null}
          </li>
        ))}
      </ol>
      {needsCode ? (
        // FR-LEASE-04 AC-10: nothing of the document shows before the link's code is verified; the core sends none.
        <Callout tone="info">{t("code.first")}</Callout>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{view.title}</CardTitle>
            <CardDescription>
              {t("meta", {
                role: roleOf(view.role),
                date: format.dateTime(new Date(view.expiresAt), { dateStyle: "long" }),
              })}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {/* Same-origin PDF served with nosniff: no sandbox, which would stop Chrome's and Safari's PDF viewers. */}
            <iframe title={t("document")} src={documentUrl(who)} className="h-[28rem] w-full rounded-md border" />
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={documentUrl(who)}
                target="_blank"
                rel="noopener"
                className={buttonVariants({ variant: "outline" })}
              >
                <ExternalLinkIcon aria-hidden />
                {t("openDocument")}
                <span className="sr-only">{t("newTab")}</span>
              </a>
              <a href={documentUrl(who)} download="bail.pdf" className={buttonVariants({ variant: "ghost" })}>
                <DownloadIcon aria-hidden />
                {t("downloadDocument")}
              </a>
            </div>
            <p className="text-muted-foreground text-xs">{t("documentHint")}</p>
            <details className="text-muted-foreground text-xs">
              <summary className="cursor-pointer">{t("technical")}</summary>
              <p className="mt-1 break-all">
                {t("fingerprint")} {view.sha256}
              </p>
            </details>
          </CardContent>
        </Card>
      )}

      <div aria-live="polite" className="grid gap-2">
        {notice ? <Callout tone={notice.tone}>{notice.text}</Callout> : null}
      </div>

      {step === "consent" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("consent.title")}</CardTitle>
            <CardDescription>{t("consent.text")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button type="button" disabled={pending} onClick={() => run(() => consentAction(who))}>
              {t("consent.accept")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => run(() => preferPaperAction(who), t("consent.paperSent"))}
            >
              {t("consent.paper")}
            </Button>
          </CardContent>
        </Card>
      ) : null}
      {step === "code" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("code.title")}</CardTitle>
            <CardDescription>{t("code.text", { email: view.maskedEmail })}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div>
              <Button
                type="button"
                variant="outline"
                disabled={pending || cooldown > 0}
                onClick={() =>
                  run(
                    () => sendCodeAction(who),
                    t("code.sent", { email: view.maskedEmail }),
                    () => setCooldown(60),
                  )
                }
              >
                {cooldown > 0 ? t("code.resendIn", { seconds: cooldown }) : t("code.send")}
              </Button>
            </div>
            <p className="text-muted-foreground text-xs">{t("code.wrongEmail")}</p>
            <form className="flex flex-wrap items-end gap-2" action={(form) => run(() => verifyCodeAction(who, form))}>
              <label className="grid gap-1 text-sm">
                {t("code.label")}
                <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={CONTROL} />
              </label>
              <Button type="submit" pending={pending}>
                {t("code.verify")}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}
      {step === "sign" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("sign.title")}</CardTitle>
            <CardDescription>{t("sign.text")}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4"
              onSubmit={(event) => {
                // Not a form action: React would clear the typed name when the core asks to confirm a variation.
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                form.set("drawing", drawing);
                run(() => signAction(who, form));
              }}
            >
              <label className="grid gap-1 text-sm">
                {t("sign.name")}
                <input
                  name="typedName"
                  defaultValue={view.expectedName}
                  autoComplete="name"
                  className={`${CONTROL} max-w-md`}
                />
              </label>
              {variation ? (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="confirmVariation" className="accent-primary size-4" />
                  {t("sign.confirmVariation", { name: view.expectedName })}
                </label>
              ) : null}
              <div className="grid gap-1 text-sm">
                {t("sign.drawing")}
                <DrawingPad onChange={setDrawing} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={read}
                  onChange={(event) => setRead(event.target.checked)}
                  className="accent-primary size-4"
                />
                {t("sign.read")}
              </label>
              <div className="max-sm:bg-background max-sm:sticky max-sm:bottom-0 max-sm:-mx-(--card-spacing) max-sm:border-t max-sm:px-(--card-spacing) max-sm:py-3 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <Button type="submit" disabled={pending || !read} className="max-sm:h-13 max-sm:w-full">
                  {t("sign.submit")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {open ? (
        <div>
          {declining ? (
            <form className="grid max-w-md gap-2" action={(form) => run(() => declineAction(who, form))}>
              <label className="grid gap-1 text-sm">
                {t("decline.reason")}
                <textarea
                  name="reason"
                  maxLength={500}
                  rows={3}
                  className="border-input bg-background rounded-md border p-2 text-sm"
                />
              </label>
              <div className="flex gap-2">
                <Button type="submit" variant="destructive" pending={pending}>
                  {t("decline.submit")}
                </Button>
                <Button type="button" variant="outline" onClick={() => setDeclining(false)}>
                  {t("decline.cancel")}
                </Button>
              </div>
            </form>
          ) : (
            <Button type="button" variant="outline" onClick={() => setDeclining(true)}>
              {t("decline.open")}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
