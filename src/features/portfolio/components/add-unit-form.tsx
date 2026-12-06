"use client";

import { useActionState, useId } from "react";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { addUnit } from "../server/add-unit.action";

export function AddUnitForm({ buildingId }: { buildingId: string }) {
  const t = useTranslations("portfolio.addUnit");
  const [state, action, pending] = useActionState(addUnit.bind(null, buildingId), null);
  const id = useId();

  return (
    <form action={action} className="mb-4 grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {t("label")}
      </label>
      <div className="flex flex-wrap gap-2">
        <Input id={id} name="label" maxLength={20} required className="max-w-52" />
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
