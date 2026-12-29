"use client";

import { useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { bffFetch } from "@/lib/bff-client";
import { getClientLogger } from "@/lib/observability/logger/logger.client";
import { withReturnTo } from "@/lib/return-to";
import { useErrorMessage } from "@/lib/use-error-message";

import type { AccountSignInAnswer } from "../account-outcomes";
import { type LoginValues, loginSchema } from "../schemas";
import { AuthenticatorAppPrompt } from "./authenticator-app-prompt";
import { PasswordField } from "./password-field";
import { SignInChallenge } from "./sign-in-challenge";
import { TextField } from "./text-field";
import { UnavailableNotice } from "./unavailable-notice";
import { useValidationMessage } from "./use-validation-message";

const logger = getClientLogger("auth");

type Pending = Extract<AccountSignInAnswer, { outcome: "challenge" }> & {
  email: string;
};
type Refusal = Exclude<AccountSignInAnswer["outcome"], "signedIn" | "challenge">;

/**
 * Sign-in with an email and password. When the BFF signs people in through Tisseria (`enabled`), the form sends the
 * credentials to the webapp's own route, which relays them to the BFF; a second step (a code, a new password) follows
 * on the same screen. Otherwise it says plainly that nothing was sent and no session exists.
 */
export function LoginForm({ enabled = false, returnTo = "/dashboard" }: { enabled?: boolean; returnTo?: string }) {
  const t = useTranslations("auth");
  const message = useValidationMessage();
  const toErrorMessage = useErrorMessage();
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [failure, setFailure] = useState<{
    message: string;
    reference?: string;
  } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  // Set when Escalia recommends the authenticator app after this sign-in: where to go if the person says not now.
  const [recommendation, setRecommendation] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  function settle(answer: AccountSignInAnswer, email: string) {
    if (answer.outcome === "signedIn" && answer.recommendAuthenticatorApp) {
      setBusy(false);
      setPending(null);
      setRecommendation(answer.redirectTo);
      return;
    }
    if (answer.outcome === "signedIn") {
      // Full navigation so the new HttpOnly cookies are used for the first authenticated render.
      window.location.assign(answer.redirectTo);
      return;
    }
    setBusy(false);
    if (answer.outcome === "challenge") {
      setPending({ ...answer, email });
      return;
    }
    setPending(null);
    setRefusal(answer.outcome);
  }

  async function onSubmit(values: LoginValues) {
    if (!enabled) {
      logger.info("auth.login.provider_unavailable", {
        outcome: "not_configured",
      });
      setSubmitted(true);
      return;
    }
    setBusy(true);
    setRefusal(null);
    setFailure(null);
    try {
      const answer = await bffFetch<AccountSignInAnswer>("/api/bff/account/sign-in", {
        method: "POST",
        body: { email: values.email, password: values.password, returnTo },
      });
      settle(answer, values.email);
    } catch (error) {
      setBusy(false);
      setFailure(toErrorMessage(error));
    }
  }

  if (recommendation) {
    return <AuthenticatorAppPrompt continueTo={recommendation} />;
  }

  if (pending) {
    return (
      <SignInChallenge
        pending={pending}
        returnTo={returnTo}
        onAnswer={(answer) => settle(answer, pending.email)}
        onRestart={() => setPending(null)}
      />
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4" aria-busy={busy}>
      <TextField
        label={t("fields.email")}
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        error={message(errors.email)}
        {...register("email")}
      />
      <PasswordField
        label={t("fields.password")}
        description={enabled ? undefined : t("login.passwordHelp")}
        autoComplete="current-password"
        error={message(errors.password)}
        {...register("password")}
      />
      <div className="flex justify-end">
        <Link
          href="/forgot-password"
          className="hover:text-foreground focus-visible:ring-ring rounded-sm text-sm underline underline-offset-4 focus-visible:ring-2"
        >
          {t("login.forgot")}
        </Link>
      </div>
      {submitted ? <UnavailableNotice /> : null}
      {refusal ? (
        <Callout tone="danger" role="alert">
          {t(`login.refusal.${refusal}`)}
        </Callout>
      ) : null}
      {failure ? (
        <Callout tone="danger" role="alert" title={t("login.refusal.unavailable")}>
          {failure.message}
          {failure.reference ? <span className="block font-mono text-xs">{failure.reference}</span> : null}
        </Callout>
      ) : null}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? t("login.submitting") : t("login.submit")}
      </Button>
      <p className="text-muted-foreground text-center text-sm">
        {t("login.noAccount")}{" "}
        <Link
          href={withReturnTo("/register", returnTo)}
          className="text-foreground focus-visible:ring-ring rounded-sm font-medium underline underline-offset-4 focus-visible:ring-2"
        >
          {t("login.createAccount")}
        </Link>
      </p>
    </form>
  );
}
