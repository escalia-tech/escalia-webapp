"use client";

import { useState } from "react";

import { Check, Copy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";

import type { Outcome, PaymentSignal } from "../schemas/rent-payments.schema";

export function newKey(): string {
  return crypto.randomUUID();
}

/** Today in Montréal, as the core counts days (YYYY-MM-DD). */
export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date());
}

export function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function Money({ cents }: { cents: number }) {
  const locale = useLocale();
  return <span className="tabular-nums">{formatMoney(cents, locale)}</span>;
}

export function Day({ day }: { day: string }) {
  const locale = useLocale();
  return (
    <span>
      {new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`))}
    </span>
  );
}

const TONES: Record<PaymentSignal["state"], "default" | "secondary" | "outline" | "destructive"> = {
  PENDING: "secondary",
  CONFIRMED: "default",
  CONFIRMED_DIFFERENT: "default",
  REJECTED: "destructive",
  CANCELLED: "outline",
};

export function StateBadge({ state }: { state: PaymentSignal["state"] }) {
  const t = useTranslations("payments.signal.states");
  return <Badge variant={TONES[state]}>{t(state)}</Badge>;
}

/** A value the tenant copies into their bank app, with a check once it is copied. */
export function CopyValue({ label, value, copyLabel }: { label: string; value: string; copyLabel: string }) {
  const t = useTranslations("payments.rent.howToPay");
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
      <div className="grid min-w-0 gap-0.5">
        <span className="text-muted-foreground text-xs">{label}</span>
        <span className="truncate font-mono text-sm font-medium">{value}</span>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-label={copyLabel}
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        <span aria-live="polite">{copied ? t("copied") : copyLabel}</span>
      </Button>
    </div>
  );
}

/** The words for a refusal: ours when the form caught it, the core's otherwise. */
export function useProblem() {
  const t = useTranslations("payments.signal");
  return (outcome: Outcome): string | undefined => {
    if (outcome.status === "done") return undefined;
    if (outcome.status === "invalid") return t(`problems.${outcome.reason}`);
    if (outcome.status === "reauthenticate") return t("problems.reauthenticate");
    return outcome.message ?? t("problems.refused");
  };
}
