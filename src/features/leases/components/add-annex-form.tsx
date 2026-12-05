"use client";

import { useActionState } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SuccessToast } from "@/components/feedback/success-toast";
import { Button } from "@/components/ui/button";

import { addAnnexAction } from "../server/bylaws.actions";

const INPUT = "border-input bg-background h-9 rounded-md border px-2 text-sm";

/** FR-LEASE-03 BR-6, AC-5: the landlord adds a PDF annex with a title; the core refuses the 11th. */
export function AddAnnexForm({ leaseId }: { leaseId: string }) {
  const t = useTranslations("leases");
  const [state, action, pending] = useActionState(addAnnexAction.bind(null, leaseId), undefined);
  return (
    <form action={action} className="grid gap-3 border-t pt-4" aria-label={t("annexes.add")}>
      <h3 className="text-sm font-medium">{t("annexes.add")}</h3>
      <label className="grid gap-1 text-sm">
        {t("annexes.annexTitle")}
        <input name="title" required maxLength={120} className={INPUT} />
      </label>
      <label className="grid gap-1 text-sm">
        {t("annexes.file")}
        <input name="file" type="file" accept="application/pdf" required className="text-sm" />
      </label>
      <p className="text-muted-foreground text-xs">{t("annexes.limits")}</p>
      <div aria-live="polite">
        {state?.status === "added" ? <SuccessToast message={t("annexes.added")} of={state} /> : null}
        {state?.status === "invalid" ? <Callout tone="danger">{t(`invalid.${state.reason}`)}</Callout> : null}
        {state?.status === "refused" ? (
          <Callout tone="danger">
            {state.reason ? t(`refusals.${state.reason}`) : (state.message ?? t("refused"))}
          </Callout>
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
