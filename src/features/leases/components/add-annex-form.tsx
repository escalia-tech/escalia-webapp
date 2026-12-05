"use client";

import { useActionState } from "react";

import { useTranslations } from "next-intl";

import { SuccessToast } from "@/components/feedback/success-toast";
import { CONTROL } from "@/components/forms/control";
import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { useKeptForm } from "@/components/forms/kept-form";
import { Button } from "@/components/ui/button";

import { addAnnexAction } from "../server/bylaws.actions";

/** FR-LEASE-03 BR-6, AC-5: the landlord adds a PDF annex with a title; the core refuses the 11th. */
export function AddAnnexForm({ leaseId }: { leaseId: string }) {
  const t = useTranslations("leases");
  const [state, action, pending] = useActionState(addAnnexAction.bind(null, leaseId), undefined);
  const kept = useKeptForm(action, state, (value) => value?.status === "added");
  const invalid = state?.status === "invalid" ? state.reason : undefined;
  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-3 border-t pt-4" aria-label={t("annexes.add")}>
      <h3 className="text-sm font-medium">{t("annexes.add")}</h3>
      <FormField label={t("annexes.annexTitle")} error={invalid === "annexTitle" ? t("invalid.annexTitle") : undefined}>
        <input name="title" required maxLength={120} className={CONTROL} />
      </FormField>
      <FormField
        label={t("annexes.file")}
        hint={t("annexes.limits")}
        error={invalid === "annexFile" || invalid === "annexTooLarge" ? t(`invalid.${invalid}`) : undefined}
      >
        <input name="file" type="file" accept="application/pdf" required className="text-sm" />
      </FormField>
      <div aria-live="polite">
        {state?.status === "added" ? <SuccessToast message={t("annexes.added")} of={state} /> : null}
        {state?.status === "invalid" ? <FormAlert of={state}>{t(`invalid.${state.reason}`)}</FormAlert> : null}
        {state?.status === "refused" ? (
          <FormAlert of={state}>
            {state.reason ? t(`refusals.${state.reason}`) : (state.message ?? t("refused"))}
          </FormAlert>
        ) : null}
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {t("annexes.addButton")}
        </Button>
      </div>
    </form>
  );
}
