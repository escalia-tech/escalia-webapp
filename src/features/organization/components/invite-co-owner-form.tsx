"use client";

import { useActionState } from "react";

import { useFormatter, useTranslations } from "next-intl";

import { SuccessToast } from "@/components/feedback/success-toast";
import { FormAlert } from "@/components/forms/form-alert";
import { useKeptForm } from "@/components/forms/kept-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { type InviteCoOwnerState, inviteCoOwnerAction } from "../server/organization.actions";

/** FR-PORT-01 BR-15: the owner invites a co-owner by email; the link is valid 7 days and works once. */
export function InviteCoOwnerForm() {
  const t = useTranslations("organization.invite");
  const format = useFormatter();
  const [state, action, pending] = useActionState<InviteCoOwnerState, FormData>(inviteCoOwnerAction, undefined);
  const kept = useKeptForm(action, state, (value) => value?.status === "sent");

  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-3">
      <h3 className="text-sm font-semibold">{t("title")}</h3>
      <p className="text-muted-foreground text-sm">{t("description")}</p>
      <div aria-live="polite">
        {state?.status === "sent" ? (
          <SuccessToast
            of={state}
            message={
              state.expiresAt
                ? t("sentUntil", {
                    email: state.email,
                    date: format.dateTime(new Date(state.expiresAt), { dateStyle: "medium" }),
                  })
                : t("sent", { email: state.email })
            }
          />
        ) : null}
        {state?.status === "invalid" ? <FormAlert of={state}>{t("invalid")}</FormAlert> : null}
        {state?.status === "rateLimited" ? <FormAlert of={state}>{t("rateLimited")}</FormAlert> : null}
        {state?.status === "refused" ? <FormAlert of={state}>{state.message ?? t("refused")}</FormAlert> : null}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="co-owner-email">{t("email")}</Label>
        <div className="flex flex-wrap gap-2">
          <Input id="co-owner-email" name="email" type="email" required autoComplete="off" className="max-w-sm" />
          <Button type="submit" pending={pending} aria-busy={pending}>
            {t("submit")}
          </Button>
        </div>
      </div>
    </form>
  );
}
