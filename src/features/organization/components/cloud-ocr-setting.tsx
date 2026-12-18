"use client";

import { useActionState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { SuccessToast } from "@/components/feedback/success-toast";
import { FormAlert } from "@/components/forms/form-alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";

import { type CloudOcrState, setCloudOcrAction } from "../server/organization.actions";

interface CloudOcrSettingProps {
  allowed: boolean;
  available: boolean;
  owner: boolean;
}

/**
 * Settings → Organization, hybrid OCR: the owner allows or stops cloud reading (Amazon Textract, Canada) of the lease
 * pages Escalia's own engines read badly. Off by default; the Law 25 notice says what leaves and where it goes.
 */
export function CloudOcrSetting({ allowed, available, owner }: CloudOcrSettingProps) {
  const t = useTranslations("organization.cloudOcr");
  const [state, action] = useActionState<CloudOcrState, FormData>(setCloudOcrAction, undefined);
  const [pending, startTransition] = useTransition();
  const checked = state?.status === "saved" ? state.allowed : allowed;
  const status = checked ? t("on") : t("off");

  function change(next: boolean) {
    const form = new FormData();
    form.set("allowed", String(next));
    startTransition(() => action(form));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div aria-live="polite">
          {state?.status === "saved" ? (
            <SuccessToast message={state.allowed ? t("allowed") : t("stopped")} of={state} />
          ) : null}
          {state?.status === "refused" ? <FormAlert of={state}>{state.message ?? t("refused")}</FormAlert> : null}
        </div>
        <Field orientation="horizontal">
          <Switch
            id="organization-cloud-ocr"
            checked={checked}
            disabled={!owner || !available || pending}
            aria-busy={pending}
            onCheckedChange={change}
          />
          <FieldLabel htmlFor="organization-cloud-ocr" className="font-normal">
            {t("label")}
          </FieldLabel>
        </Field>
        <FieldDescription>{t("help")}</FieldDescription>
        <p className="text-muted-foreground text-sm">{t("notice")}</p>
        <p className="text-sm font-medium">
          {available ? status : t("unavailable")}
          {available && !owner ? ` ${t("ownerOnly")}` : null}
        </p>
      </CardContent>
    </Card>
  );
}
