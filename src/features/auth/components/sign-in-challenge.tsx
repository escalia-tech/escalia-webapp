"use client";

import { useState } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { bffFetch } from "@/lib/bff-client";
import { useErrorMessage } from "@/lib/use-error-message";

import { type AccountSignInAnswer, asksForCode } from "../account-outcomes";
import { PasswordField } from "./password-field";
import { TextField } from "./text-field";

type Pending = Extract<AccountSignInAnswer, { outcome: "challenge" }> & {
  email: string;
};

/**
 * The second step of a sign-in: the code sent by email or SMS, the code of an authenticator app (with its setup key
 * the first time), or a new password. A step this screen cannot do sends the person back to the first step.
 */
export function SignInChallenge({
  pending,
  returnTo,
  onAnswer,
  onRestart,
}: {
  pending: Pending;
  returnTo: string;
  onAnswer: (answer: AccountSignInAnswer) => void;
  onRestart: () => void;
}) {
  const t = useTranslations("auth.challenge");
  const toErrorMessage = useErrorMessage();
  const [value, setValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const challenge = pending.challenge;
  const code = asksForCode(challenge);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (value.trim() === "") {
      setProblem(t(code ? "codeRequired" : "passwordRequired"));
      return;
    }
    if (!code && value !== confirm) {
      setProblem(t("passwordMismatch"));
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const answer = await bffFetch<AccountSignInAnswer>("/api/bff/account/challenge", {
        method: "POST",
        body: {
          email: pending.email,
          returnTo,
          ...(code ? { code: value.trim() } : { newPassword: value }),
        },
      });
      setBusy(false);
      onAnswer(answer);
    } catch (error) {
      setBusy(false);
      setProblem(toErrorMessage(error).message);
    }
  }

  if (challenge === "MFA_SELECTION_REQUIRED") {
    return (
      <div className="space-y-4">
        <Callout tone="info">{t("unsupported")}</Callout>
        <Button type="button" variant="outline" className="w-full" onClick={onRestart}>
          {t("restart")}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-busy={busy}>
      <h2 className="text-base font-semibold">{t(`title.${challenge}`)}</h2>
      <p className="text-muted-foreground text-sm">
        {pending.destination ? t("sentTo", { destination: pending.destination }) : t(`help.${challenge}`)}
      </p>
      {pending.secretCode ? (
        <Callout tone="info" title={t("setupKey")}>
          <span className="block font-mono text-sm break-all">{pending.secretCode}</span>
        </Callout>
      ) : null}
      {code ? (
        <TextField
          label={t("code")}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={16}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      ) : (
        <>
          <PasswordField
            label={t("newPassword")}
            autoComplete="new-password"
            autoFocus
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
          <PasswordField
            label={t("confirmPassword")}
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </>
      )}
      {problem ? (
        <Callout tone="danger" role="alert">
          {problem}
        </Callout>
      ) : null}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? t("verifying") : t("verify")}
      </Button>
      <Button type="button" variant="ghost" className="w-full" onClick={onRestart}>
        {t("restart")}
      </Button>
    </form>
  );
}
