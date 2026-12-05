"use client";

import { useActionState } from "react";

import { useTranslations } from "next-intl";

import { SuccessToast } from "@/components/feedback/success-toast";
import { FormAlert } from "@/components/forms/form-alert";
import { useKeptForm } from "@/components/forms/kept-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { type OrganizationFormState, renameOrganizationAction } from "../server/organization.actions";

/** The owner renames the organization (FR-PORT-01, audited `ORGANIZATION_RENAMED` by the core). */
export function RenameOrganizationForm({ name }: { name: string }) {
  const t = useTranslations("organization.settings");
  const [state, action, pending] = useActionState<OrganizationFormState, FormData>(renameOrganizationAction, undefined);
  const kept = useKeptForm(action, state);

  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-3">
      <div aria-live="polite">
        {state?.status === "saved" ? <SuccessToast message={t("renamed")} of={state} /> : null}
        {state?.status === "invalid" ? <FormAlert of={state}>{t("invalid")}</FormAlert> : null}
        {state?.status === "refused" ? <FormAlert of={state}>{state.message ?? t("refused")}</FormAlert> : null}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="organization-rename">{t("name")}</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="organization-rename"
            name="name"
            defaultValue={name}
            required
            maxLength={120}
            className="max-w-sm"
          />
          <Button type="submit" variant="outline" disabled={pending} aria-busy={pending}>
            {t("rename")}
          </Button>
        </div>
      </div>
    </form>
  );
}
