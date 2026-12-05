"use client";

import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import type { PaymentMethod } from "@/features/rent-payments/schemas/rent-payments.schema";

import type { MethodRequest } from "../schemas/payment-methods.schema";
import type { MethodOutcome } from "../server/payment-methods.service";

/** A method by its name; OTHER by what it stands for on the lease, when known. */
export function MethodName({ method, otherLabel }: { method: PaymentMethod; otherLabel?: string | null }) {
  const t = useTranslations("payments.signal.methods");
  return <>{method === "OTHER" && otherLabel ? otherLabel : t(method)}</>;
}

const TONES: Record<MethodRequest["state"], "secondary" | "default" | "destructive"> = {
  PENDING: "secondary",
  ACCEPTED: "default",
  DECLINED: "destructive",
};

export function RequestBadge({ state }: { state: MethodRequest["state"] }) {
  const t = useTranslations("payments.methods.states");
  return <Badge variant={TONES[state]}>{t(state)}</Badge>;
}

/** The words for a refusal: ours when the form caught it, the core's otherwise; null for the self-help callout. */
export function useMethodProblem() {
  const t = useTranslations("payments.methods.problems");
  return (outcome: MethodOutcome): string | undefined => {
    if (outcome.status === "done") return undefined;
    if (outcome.status === "invalid") return t(outcome.reason);
    return outcome.message ?? t("refused");
  };
}
