"use client";

import { useActionState } from "react";

import { useTranslations } from "next-intl";

import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { useKeptForm } from "@/components/forms/kept-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { type CreateBuildingState, createBuildingAction } from "../server/create-building.action";

export function NewBuildingForm() {
  const t = useTranslations("portfolio.new");
  const [state, action, pending] = useActionState<CreateBuildingState, FormData>(createBuildingAction, undefined);
  const kept = useKeptForm(action, state);

  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid max-w-xl gap-4">
      {state?.error === "invalid" ? <FormAlert of={state}>{t("invalid")}</FormAlert> : null}
      {state?.error === "refused" ? <FormAlert of={state}>{state.message ?? t("refused")}</FormAlert> : null}
      <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
        <FormField label={t("civicNumber")}>
          <Input name="civicNumber" required autoComplete="off" inputMode="numeric" />
        </FormField>
        <FormField label={t("street")}>
          <Input name="street" required autoComplete="address-line1" />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
        <FormField label={t("city")}>
          <Input name="city" required autoComplete="address-level2" />
        </FormField>
        <FormField label={t("postalCode")} hint={t("postalCodeHint")}>
          <Input
            name="postalCode"
            required
            autoComplete="postal-code"
            autoCapitalize="characters"
            maxLength={7}
            pattern="[A-Za-z][0-9][A-Za-z] ?[0-9][A-Za-z][0-9]"
            placeholder="H2X 1Y4"
          />
        </FormField>
      </div>
      <FormField label={t("displayName")} optional>
        <Input name="displayName" autoComplete="off" />
      </FormField>
      <fieldset className="grid gap-3">
        <legend className="text-sm font-medium">{t("unitsLegend")}</legend>
        <p className="text-muted-foreground text-sm">{t("unitsHelp")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("unitCount")} optional>
            <Input name="unitCount" inputMode="numeric" autoComplete="off" />
          </FormField>
          <FormField label={t("unitRange")} optional>
            <Input name="unitRange" autoComplete="off" />
          </FormField>
        </div>
      </fieldset>
      <div>
        <Button type="submit" disabled={pending}>
          {t("submit")}
        </Button>
      </div>
    </form>
  );
}
