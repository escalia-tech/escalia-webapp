"use client";

import { useTranslations } from "next-intl";

import { LEASE_REMINDER_DAYS, type REMINDER_TONES } from "../schemas/arrears.schema";

export function ReminderTonePreview({ tone }: { tone: (typeof REMINDER_TONES)[number] }) {
  const t = useTranslations("payments.arrears.threshold");

  return (
    <details className="rounded-md border px-3">
      <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">{t("preview.title")}</summary>
      <ol className="grid gap-3 pb-3 text-sm">
        {LEASE_REMINDER_DAYS.map((day) => (
          <li key={day}>
            <p className="font-medium">{t("reminderDay", { day })}</p>
            <p>{t(`preview.${tone}.${day}`)}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}
