"use client";

import { useActionState } from "react";

import { useTranslations } from "next-intl";

import { FormField } from "@/components/forms/form-field";
import { useKeptForm } from "@/components/forms/kept-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { addUnit } from "../server/add-unit.action";

export function AddUnitForm({ buildingId }: { buildingId: string }) {
  const t = useTranslations("portfolio.addUnit");
  const [state, action, pending] = useActionState(addUnit.bind(null, buildingId), null);
  const kept = useKeptForm(action, state, (value) => value?.status === "created");

  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} className="mb-4 grid gap-2">
      <div className="flex flex-wrap gap-2">
        <FormField label={t("label")} error={state?.status === "invalid" ? t("invalid") : undefined}>
          <Input name="label" maxLength={20} required className="max-w-52" />
        </FormField>
        <Button type="submit" pending={pending}>
          {t("submit")}
        </Button>
      </div>
      {state?.status === "created" ? <p role="status">{t("created")}</p> : null}
      {state && state.status !== "created" ? (
        <p role="alert" className="text-danger-foreground">
          {state.status === "refused" ? (state.message ?? t("refused")) : t(state.status)}
        </p>
      ) : null}
    </form>
  );
}
