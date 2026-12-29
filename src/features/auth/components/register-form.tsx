"use client";

import { type ReactNode, useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldError, FieldLabel } from "@/components/ui/field";
import { Link } from "@/i18n/navigation";
import { bffFetch } from "@/lib/bff-client";
import { getClientLogger } from "@/lib/observability/logger/logger.client";
import { withReturnTo } from "@/lib/return-to";
import { useErrorMessage } from "@/lib/use-error-message";

import type { AccountSignInAnswer } from "../account-outcomes";
import { type RegisterValues, registerSchema } from "../schemas";
import { AuthenticatorAppPrompt } from "./authenticator-app-prompt";
import { PasswordField } from "./password-field";
import { PhoneField } from "./phone-field";
import { SignInChallenge } from "./sign-in-challenge";
import { TextField } from "./text-field";
import { UnavailableNotice } from "./unavailable-notice";
import { useValidationMessage } from "./use-validation-message";

const logger = getClientLogger("auth");

function LegalLink({ href, children }: { href: "/terms" | "/privacy"; children: ReactNode }) {
  const t = useTranslations("auth.shell");
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener"
      className="focus-visible:ring-ring rounded-sm font-medium underline underline-offset-4 focus-visible:ring-2"
    >
      {children}
      <span className="sr-only"> {t("newTab")}</span>
    </Link>
  );
}

type SignUpAnswer = AccountSignInAnswer | { outcome: "rejected"; redirectTo: string };
type Pending = Extract<AccountSignInAnswer, { outcome: "challenge" }> & { email: string };
type Refusal = Exclude<SignUpAnswer["outcome"], "signedIn" | "challenge">;

/**
 * Sign-up form: first name, last name, email, optional international phone, password and terms. No role,
 * organisation or subscription is requested or implied. With account sign-in on (`enabled`), the email and password
 * open an account and the same screen asks for the code Tisseria has just sent, which signs the person in: one code,
 * no second sign-in. An email that already had an account sees the same step. Otherwise nothing is sent and the form
 * says so.
 */
export function RegisterForm({ enabled = false, returnTo = "/dashboard" }: { enabled?: boolean; returnTo?: string }) {
  const t = useTranslations("auth");
  const message = useValidationMessage();
  const toErrorMessage = useErrorMessage();
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [codeRefused, setCodeRefused] = useState(false);
  // Set when Escalia recommends the authenticator app after this first sign-in: where to go if the person says not now.
  const [recommendation, setRecommendation] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ message: string; reference?: string } | null>(null);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      phoneCountry: "CA",
      phone: "",
      password: "",
      acceptTerms: false,
    },
  });

  function settle(answer: SignUpAnswer, email: string) {
    if (answer.outcome === "signedIn" && answer.recommendAuthenticatorApp) {
      setPending(null);
      setRecommendation(answer.redirectTo);
      return;
    }
    if (answer.outcome === "signedIn") {
      // Full navigation so the new HttpOnly cookies are used for the first authenticated render.
      window.location.assign(answer.redirectTo);
      return;
    }
    if (answer.outcome === "challenge") {
      setCodeRefused(false);
      setPending({ ...answer, email });
      return;
    }
    if (answer.outcome === "invalidCredentials" && pending) {
      // A wrong code, or an email that already had an account (no code was sent): the step stays.
      setCodeRefused(true);
      return;
    }
    setPending(null);
    setRefusal(answer.outcome);
  }

  async function onSubmit(values: RegisterValues) {
    if (!enabled) {
      logger.info("auth.register.provider_unavailable", { outcome: "not_configured" });
      setSubmitted(true);
      return;
    }
    setBusy(true);
    setRefusal(null);
    setFailure(null);
    try {
      const answer = await bffFetch<SignUpAnswer>("/api/bff/account/sign-up", {
        method: "POST",
        body: {
          email: values.email,
          password: values.password,
          name: `${values.firstName.trim()} ${values.lastName.trim()}`.trim(),
          returnTo,
        },
      });
      settle(answer, values.email);
    } catch (error) {
      setFailure(toErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (recommendation) {
    return <AuthenticatorAppPrompt continueTo={recommendation} />;
  }

  if (pending) {
    return (
      <div className="space-y-4">
        <Callout tone="success" role="status" title={t("register.createdTitle")}>
          {t("register.created")}
        </Callout>
        {codeRefused ? (
          <Callout tone="danger" role="alert">
            {t("register.codeRefused")}
          </Callout>
        ) : null}
        <SignInChallenge
          pending={pending}
          returnTo={returnTo}
          onAnswer={(answer) => settle(answer, pending.email)}
          onRestart={() => setPending(null)}
        />
        <Button asChild variant="outline" className="w-full">
          <Link href={withReturnTo("/login", returnTo)}>{t("register.signIn")}</Link>
        </Button>
      </div>
    );
  }

  const termsError = message(errors.acceptTerms);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4" aria-busy={busy}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("fields.firstName")}
          autoComplete="given-name"
          error={message(errors.firstName)}
          {...register("firstName")}
        />
        <TextField
          label={t("fields.lastName")}
          autoComplete="family-name"
          error={message(errors.lastName)}
          {...register("lastName")}
        />
      </div>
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
      <Controller
        control={control}
        name="phone"
        render={({ field }) => (
          <Controller
            control={control}
            name="phoneCountry"
            render={({ field: country }) => (
              <PhoneField
                country={country.value}
                number={field.value}
                onCountryChange={country.onChange}
                onNumberChange={field.onChange}
                onBlur={field.onBlur}
                error={message(errors.phone)}
              />
            )}
          />
        )}
      />
      <PasswordField
        label={t("fields.password")}
        description={t("register.passwordHelp")}
        autoComplete="new-password"
        error={message(errors.password)}
        {...register("password")}
      />

      <Controller
        control={control}
        name="acceptTerms"
        render={({ field }) => (
          <Field orientation="horizontal" data-invalid={Boolean(termsError)}>
            <Checkbox
              id="accept-terms"
              checked={field.value}
              onCheckedChange={(checked) => field.onChange(checked === true)}
              aria-invalid={Boolean(termsError)}
              aria-describedby={termsError ? "accept-terms-error" : undefined}
            />
            <FieldContent>
              <FieldLabel htmlFor="accept-terms" className="block leading-5 font-normal">
                {t.rich("register.terms", {
                  terms: (chunks) => <LegalLink href="/terms">{chunks}</LegalLink>,
                  privacy: (chunks) => <LegalLink href="/privacy">{chunks}</LegalLink>,
                })}
              </FieldLabel>
              {termsError ? <FieldError id="accept-terms-error">{termsError}</FieldError> : null}
            </FieldContent>
          </Field>
        )}
      />

      {submitted ? <UnavailableNotice /> : null}
      {refusal ? (
        <Callout tone="danger" role="alert">
          {refusal === "rejected" || refusal === "tooManyAttempts"
            ? t(`register.refusal.${refusal}`)
            : t(`login.refusal.${refusal}`)}
        </Callout>
      ) : null}
      {failure ? (
        <Callout tone="danger" role="alert">
          {failure.message}
          {failure.reference ? <span className="block font-mono text-xs">{failure.reference}</span> : null}
        </Callout>
      ) : null}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? t("register.submitting") : t("register.submit")}
      </Button>
      <p className="text-muted-foreground text-center text-sm">
        {t("register.haveAccount")}{" "}
        <Link
          href={withReturnTo("/login", returnTo)}
          className="text-foreground focus-visible:ring-ring rounded-sm font-medium underline underline-offset-4 focus-visible:ring-2"
        >
          {t("register.signIn")}
        </Link>
      </p>
    </form>
  );
}
