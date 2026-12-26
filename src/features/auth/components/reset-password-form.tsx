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
import { useErrorMessage } from "@/lib/use-error-message";

import { type ResetWithCodeValues, resetWithCodeSchema } from "../schemas";
import { PasswordField } from "./password-field";
import { TextField } from "./text-field";
import { UnavailableNotice } from "./unavailable-notice";
import { useValidationMessage } from "./use-validation-message";

const logger = getClientLogger("auth");

type Outcome = "reset" | "codeInvalid" | "codeExpired" | "tooManyAttempts";

/**
 * Sets a new password with the code received by email (account sign-in on, `enabled`). Without it, nothing is sent
 * or stored and the form says so.
 */
export function ResetPasswordForm({ enabled = false }: { enabled?: boolean }) {
  const t = useTranslations("auth");
  const message = useValidationMessage();
  const toErrorMessage = useErrorMessage();
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [failure, setFailure] = useState<{
    message: string;
    reference?: string;
  } | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetWithCodeValues>({
    resolver: zodResolver(resetWithCodeSchema),
    defaultValues: { email: "", code: "", password: "", confirmPassword: "" },
  });

  async function onSubmit(values: ResetWithCodeValues) {
    if (!enabled) {
      logger.info("auth.reset_password.provider_unavailable", {
        outcome: "not_configured",
      });
      setSubmitted(true);
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      const answer = await bffFetch<{ outcome: Outcome }>("/api/bff/account/password/reset", {
        method: "POST",
        body: {
          email: values.email,
          code: values.code,
          password: values.password,
        },
      });
      setOutcome(answer.outcome);
    } catch (error) {
      setFailure(toErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (outcome === "reset") {
    return (
      <div className="space-y-4">
        <Callout tone="success" role="status">
          {t("reset.done")}
        </Callout>
        <Button asChild className="w-full">
          <Link href="/login">{t("reset.back")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4" aria-busy={busy}>
      {enabled ? null : <Callout tone="info">{t("reset.linkNote")}</Callout>}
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
      <TextField
        label={t("fields.code")}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={16}
        error={message(errors.code)}
        {...register("code")}
      />
      <PasswordField
        label={t("fields.newPassword")}
        autoComplete="new-password"
        error={message(errors.password)}
        {...register("password")}
      />
      <PasswordField
        label={t("fields.confirmPassword")}
        autoComplete="new-password"
        error={message(errors.confirmPassword)}
        {...register("confirmPassword")}
      />
      {submitted ? <UnavailableNotice /> : null}
      {outcome ? (
        <Callout tone="danger" role="alert">
          {t(`reset.refusal.${outcome}`)}
        </Callout>
      ) : null}
      {failure ? (
        <Callout tone="danger" role="alert">
          {failure.message}
          {failure.reference ? <span className="block font-mono text-xs">{failure.reference}</span> : null}
        </Callout>
      ) : null}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? t("reset.submitting") : t("reset.submit")}
      </Button>
      <p className="text-center text-sm">
        <Link
          href="/login"
          className="focus-visible:ring-ring rounded-sm underline underline-offset-4 focus-visible:ring-2"
        >
          {t("reset.back")}
        </Link>
      </p>
    </form>
  );
}
