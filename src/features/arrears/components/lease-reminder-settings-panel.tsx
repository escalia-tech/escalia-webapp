"use client";

import { useId, useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SuccessToast } from "@/components/feedback/success-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";

import {
  type ArrearsOutcome,
  LEASE_REMINDER_DAYS,
  type LeaseReminderSettings,
  REMINDER_TONES,
} from "../schemas/arrears.schema";
import { updateLeaseReminderSettingsAction } from "../server/arrears.actions";
import { ReminderTonePreview } from "./reminder-tone-preview";

function selection(value: boolean | null | undefined) {
  if (value === true) return "enabled";
  if (value === false) return "disabled";
  return "inherit";
}

export function LeaseReminderSettingsPanel({
  leaseId,
  settings,
}: {
  leaseId: string;
  settings: LeaseReminderSettings;
}) {
  const t = useTranslations("payments.arrears");
  const id = useId();
  const [pending, start] = useTransition();
  const [outcome, setOutcome] = useState<ArrearsOutcome | null>(null);
  const [tone, setTone] = useState<(typeof REMINDER_TONES)[number] | "inherit">(settings.reminderTone ?? "inherit");
  let error: string | undefined;
  if (outcome?.status === "invalid") error = t(`problems.${outcome.reason}`);
  if (outcome?.status === "refused") error = outcome.message ?? t("problems.refused");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("leaseSettings.title")}</CardTitle>
        <CardDescription>{t("leaseSettings.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          aria-label={t("leaseSettings.title")}
          aria-describedby={error ? `${id}-error` : undefined}
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            start(async () => setOutcome(await updateLeaseReminderSettingsAction(leaseId, form)));
          }}
        >
          <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
            <div className="grid content-start gap-2">
              <Label htmlFor={`${id}-tone`}>{t("threshold.reminderTone")}</Label>
              <NativeSelect
                id={`${id}-tone`}
                name="reminderTone"
                value={tone}
                onChange={(event) => setTone(REMINDER_TONES.find((item) => item === event.target.value) ?? "inherit")}
              >
                <option value="inherit">{t("leaseSettings.inherit")}</option>
                {REMINDER_TONES.map((tone) => (
                  <option key={tone} value={tone}>
                    {t(`threshold.tones.${tone}`)}
                  </option>
                ))}
              </NativeSelect>
              {tone !== "inherit" ? <ReminderTonePreview tone={tone} /> : null}
            </div>
            {LEASE_REMINDER_DAYS.map((day) => (
              <div key={day} className="grid content-start gap-2">
                <Label htmlFor={`${id}-day-${day}`}>{t("threshold.reminderDay", { day })}</Label>
                <NativeSelect
                  id={`${id}-day-${day}`}
                  name={`remindOnDay${day}`}
                  defaultValue={selection(settings[`remindOnDay${day}`])}
                >
                  <option value="inherit">{t("leaseSettings.inherit")}</option>
                  <option value="enabled">{t("leaseSettings.enabled")}</option>
                  <option value="disabled">{t("leaseSettings.disabled")}</option>
                </NativeSelect>
              </div>
            ))}
            <div className="grid content-start gap-2 sm:col-span-2">
              <Label htmlFor={`${id}-personal-line`}>{t("leaseSettings.personalLine")}</Label>
              <textarea
                id={`${id}-personal-line`}
                name="personalLine"
                maxLength={300}
                defaultValue={settings.personalLine ?? ""}
                aria-describedby={`${id}-personal-line-help`}
                className="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 min-h-20 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm"
              />
              <p id={`${id}-personal-line-help`} className="text-muted-foreground text-xs">
                {t("leaseSettings.personalLineHelp")}
              </p>
            </div>
          </fieldset>
          {error ? (
            <Callout id={`${id}-error`} tone="danger" role="alert">
              {error}
            </Callout>
          ) : null}
          {outcome?.status === "done" ? <SuccessToast message={t("leaseSettings.saved")} of={outcome} /> : null}
          <Button type="submit" pending={pending} className="justify-self-start">
            {t("threshold.submit")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
