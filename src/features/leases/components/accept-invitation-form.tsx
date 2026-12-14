"use client";

import { useActionState, useState, useTransition } from "react";

import { useLocale, useTranslations } from "next-intl";

import { SuccessToast } from "@/components/feedback/success-toast";
import { CONTROL } from "@/components/forms/control";
import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { useKeptForm } from "@/components/forms/kept-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";

import { LANGUAGES } from "../schemas/leases.schema";
import { type AcceptFormState, acceptInvitationAction, requestNewInvitationAction } from "../server/leases.actions";
import type { RequestOutcome } from "../server/leases.service";

/** FR-TEN-01 BR-2, BR-3: the signed-in person joins the lease and accepts the terms. */
export function AcceptInvitationForm({ token, expired = false }: { token: string; expired?: boolean }) {
  const t = useTranslations("leases");
  const locale = useLocale();
  const [state, action, pending] = useActionState<AcceptFormState, FormData>(
    acceptInvitationAction.bind(null, token),
    undefined,
  );
  const kept = useKeptForm(action, state);
  const [asking, ask] = useTransition();
  const [asked, setAsked] = useState<RequestOutcome | undefined>();
  const refused = state?.status === "refused" ? state : undefined;
  if (expired) {
    return (
      <div className="grid gap-3">
        {asked?.status === "requested" ? <SuccessToast message={t("accept.requestSent")} of={asked} /> : null}
        {asked?.status === "refused" ? <FormAlert of={asked}>{t("refused")}</FormAlert> : null}
        <div>
          <Button
            type="button"
            pending={asking}
            onClick={() => ask(async () => setAsked(await requestNewInvitationAction(token)))}
          >
            {t("accept.requestNew")}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>{t("accept.title")}</CardTitle>
        <CardDescription>{t("accept.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-4">
          <div aria-live="polite" className="grid gap-2">
            {state?.status === "invalid" ? <FormAlert of={state}>{t(`invalid.${state.reason}`)}</FormAlert> : null}
            {refused ? (
              <FormAlert of={refused}>
                {refused.reason ? t(`refusals.${refused.reason}`) : (refused.message ?? t("refused"))}
              </FormAlert>
            ) : null}
            {asked?.status === "requested" ? <SuccessToast message={t("accept.requestSent")} of={asked} /> : null}
          </div>
          <FormField label={t("accept.language")}>
            <select name="language" defaultValue={locale.startsWith("en") ? "en" : "fr"} className={CONTROL}>
              {LANGUAGES.map((one) => (
                <option key={one} value={one}>
                  {t(`languages.${one}`)}
                </option>
              ))}
            </select>
          </FormField>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="terms" required className="accent-primary size-4" />
              {t("accept.terms")}
            </label>
            <Link href="/terms" target="_blank" rel="noopener" className="text-primary underline underline-offset-4">
              {t("accept.read")}
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="privacy" required className="accent-primary size-4" />
              {t("accept.privacy")}
            </label>
            <Link href="/privacy" target="_blank" rel="noopener" className="text-primary underline underline-offset-4">
              {t("accept.read")}
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" pending={pending}>
              {t("accept.submit")}
            </Button>
            {refused?.reason === "invitationExpired" ? (
              <Button
                type="button"
                variant="outline"
                disabled={asking}
                onClick={() => ask(async () => setAsked(await requestNewInvitationAction(token)))}
              >
                {t("accept.requestNew")}
              </Button>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
