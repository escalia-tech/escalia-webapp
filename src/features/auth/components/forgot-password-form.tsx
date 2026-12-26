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

import { type ForgotPasswordValues, forgotPasswordSchema } from "../schemas";
import { TextField } from "./text-field";
import { UnavailableNotice } from "./unavailable-notice";
import { useValidationMessage } from "./use-validation-message";

const logger = getClientLogger("auth");

/**
 * Asks for a reset code by email. With account sign-in on (`enabled`), the answer is the same whether the account
 * exists or not; then the person enters the code on the reset screen. Otherwise nothing is sent and it says so.
 */
export function ForgotPasswordForm({ enabled = false }: { enabled?: boolean }) {
  const t = useTranslations("auth");
  const message = useValidationMessage();
  const toErrorMessage = useErrorMessage();
  const [state, setState] = useState<"idle" | "busy" | "sent" | "tooManyAttempts" | "notConfigured">("idle");
  const [failure, setFailure] = useState<{
    message: string;
    reference?: string;
  } | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: ForgotPasswordValues) {
    if (!enabled) {
      logger.info("auth.forgot_password.provider_unavailable", {
        outcome: "not_configured",
      });
      setState("notConfigured");
      return;
    }
    setState("busy");
    setFailure(null);
    try {
      const { outcome } = await bffFetch<{
        outcome: "sent" | "tooManyAttempts";
      }>("/api/bff/account/password/forgot", {
        method: "POST",
        body: { email: values.email },
      });
      setState(outcome);
    } catch (error) {
      setState("idle");
      setFailure(toErrorMessage(error));
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4" aria-busy={state === "busy"}>
      <TextField
        label={t("fields.email")}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        error={message(errors.email)}
        {...register("email")}
      />
      {state === "notConfigured" ? <UnavailableNotice /> : null}
      {state === "sent" ? (
        <Callout tone="success" role="status" title={t("forgot.sentTitle")}>
          {t("forgot.sent")}{" "}
          <Link href="/reset-password" className="font-medium underline underline-offset-4">
            {t("forgot.enterCode")}
          </Link>
        </Callout>
      ) : null}
      {state === "tooManyAttempts" ? (
        <Callout tone="danger" role="alert">
          {t("login.refusal.tooManyAttempts")}
        </Callout>
      ) : null}
      {failure ? (
        <Callout tone="danger" role="alert">
          {failure.message}
          {failure.reference ? <span className="block font-mono text-xs">{failure.reference}</span> : null}
        </Callout>
      ) : null}
      <Button type="submit" className="w-full" disabled={state === "busy"}>
        {state === "busy" ? t("forgot.submitting") : t("forgot.submit")}
      </Button>
      <p className="text-center text-sm">
        <Link
          href="/login"
          className="focus-visible:ring-ring rounded-sm underline underline-offset-4 focus-visible:ring-2"
        >
          {t("forgot.back")}
        </Link>
      </p>
    </form>
  );
}
