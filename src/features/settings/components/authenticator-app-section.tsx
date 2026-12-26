"use client";

import { useEffect, useId, useRef, useState } from "react";

import Image from "next/image";

import { Check, Copy, ShieldCheck, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { AuthenticatorAppSetup, AuthenticatorAppStatus } from "@/features/auth/account-outcomes";
import { bffFetch } from "@/lib/bff-client";
import { useErrorMessage } from "@/lib/use-error-message";

type View =
  | { step: "loading" }
  | { step: "status"; status: AuthenticatorAppStatus }
  | { step: "setup"; setup: AuthenticatorAppSetup }
  | { step: "added" };

/** The key in groups of four, easier to read and type into an app. */
function grouped(key: string): string {
  return key.replace(/(.{4})/g, "$1 ").trim();
}

/**
 * The authenticator app in the security settings (decision on the second factor). The email code stays the default
 * second step; the app is strongly recommended and never required. Adding it: scan the QR code (or type the key),
 * then enter the first code the app shows. `startSetup` opens the setup at once, when the person came from the
 * recommendation after sign-in.
 */
export function AuthenticatorAppSection({ startSetup = false }: { startSetup?: boolean }) {
  const t = useTranslations("settings.security.authenticatorApp");
  const toErrorMessage = useErrorMessage();
  const codeId = useId();
  const [view, setView] = useState<View>({ step: "loading" });
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function begin() {
    setBusy(true);
    setFailure(null);
    try {
      const setup = await bffFetch<AuthenticatorAppSetup>("/api/bff/account/authenticator-app/setup", {
        method: "POST",
      });
      setCode("");
      setCodeError(null);
      setView({ step: "setup", setup });
    } catch (error) {
      setFailure(toErrorMessage(error).message);
    } finally {
      setBusy(false);
    }
  }

  // The first load only: the latest begin and error wording are read through a ref, so a new render does not reload.
  const latest = useRef({ begin, toErrorMessage, startSetup });
  latest.current = { begin, toErrorMessage, startSetup };
  useEffect(() => {
    const controller = new AbortController();
    bffFetch<AuthenticatorAppStatus>("/api/bff/account/authenticator-app", { signal: controller.signal })
      .then((status) => {
        setView({ step: "status", status });
        if (latest.current.startSetup && !status.inUse) void latest.current.begin();
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setView({ step: "status", status: { inUse: false, recommended: false } });
        setFailure(latest.current.toErrorMessage(error).message);
      });
    return () => controller.abort();
  }, []);

  async function confirm(event: React.FormEvent) {
    event.preventDefault();
    const digits = code.replace(/\s/g, "");
    if (!/^\d{6}$/.test(digits)) {
      setCodeError(t("codeShape"));
      return;
    }
    setBusy(true);
    setFailure(null);
    setCodeError(null);
    try {
      const answer = await bffFetch<{ outcome: "added" | "codeInvalid" }>(
        "/api/bff/account/authenticator-app/confirm",
        { method: "POST", body: { code: digits } },
      );
      if (answer.outcome === "added") {
        setView({ step: "added" });
      } else {
        setCodeError(t("codeInvalid"));
      }
    } catch (error) {
      setFailure(toErrorMessage(error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="authenticator-app" aria-labelledby="authenticator-app-title" className="scroll-mt-24 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Smartphone aria-hidden="true" className="text-muted-foreground size-4" />
        <h2 id="authenticator-app-title" className="text-sm font-semibold">
          {t("title")}
        </h2>
        {view.step === "status" && view.status.inUse ? <Badge variant="secondary">{t("on")}</Badge> : null}
        {view.step === "status" && !view.status.inUse ? <Badge variant="outline">{t("recommended")}</Badge> : null}
      </div>

      {view.step === "loading" ? <Skeleton className="h-16 w-full" /> : null}

      {view.step === "status" && view.status.inUse ? (
        <p className="text-muted-foreground text-sm">{t("inUseBody")}</p>
      ) : null}

      {view.step === "status" && !view.status.inUse ? (
        <div className="space-y-3">
          <p className="text-muted-foreground text-sm">{t("offBody")}</p>
          <Button type="button" onClick={() => void begin()} disabled={busy}>
            <ShieldCheck aria-hidden="true" />
            {busy ? t("starting") : t("setUp")}
          </Button>
        </div>
      ) : null}

      {view.step === "setup" ? (
        <form onSubmit={confirm} noValidate className="space-y-4 rounded-md border p-4" aria-busy={busy}>
          <ol className="space-y-4 text-sm">
            <li className="space-y-2">
              <p className="font-medium">{t("stepScan")}</p>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                {/* A data URI drawn by the BFF, shown as an image: it never runs as markup. */}
                <Image
                  unoptimized
                  src={view.setup.qrCode}
                  alt={t("qrAlt")}
                  width={176}
                  height={176}
                  className="size-44 shrink-0 rounded-md border bg-white p-1"
                />
                <div className="min-w-0 space-y-2">
                  <p className="text-muted-foreground">{t("keyHelp")}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="bg-muted rounded px-2 py-1 font-mono text-sm break-all">
                      {grouped(view.setup.secretCode)}
                    </code>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await navigator.clipboard.writeText(view.setup.secretCode);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                    >
                      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                      <span aria-live="polite">{copied ? t("copied") : t("copyKey")}</span>
                    </Button>
                  </div>
                </div>
              </div>
            </li>
            <li className="space-y-2">
              <Field data-invalid={Boolean(codeError)}>
                <FieldLabel htmlFor={codeId}>{t("stepCode")}</FieldLabel>
                <Input
                  id={codeId}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={7}
                  className="max-w-40 font-mono tracking-widest"
                  aria-invalid={Boolean(codeError)}
                  aria-describedby={codeError ? `${codeId}-error` : `${codeId}-desc`}
                />
                {codeError ? (
                  <FieldError id={`${codeId}-error`}>{codeError}</FieldError>
                ) : (
                  <FieldDescription id={`${codeId}-desc`}>{t("codeHelp")}</FieldDescription>
                )}
              </Field>
            </li>
          </ol>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="submit" disabled={busy}>
              {busy ? t("confirming") : t("confirm")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setView({ step: "status", status: { inUse: false, recommended: true } })}
            >
              {t("cancel")}
            </Button>
          </div>
        </form>
      ) : null}

      {view.step === "added" ? (
        <Callout tone="success" role="status" title={t("addedTitle")}>
          {t("addedBody")}
        </Callout>
      ) : null}

      {failure ? (
        <Callout tone="danger" role="alert">
          {failure}
        </Callout>
      ) : null}

      {view.step === "setup" || (view.step === "status" && !view.status.inUse) ? (
        <p className="text-muted-foreground text-xs">{t("emailCodeNote")}</p>
      ) : null}
    </section>
  );
}
