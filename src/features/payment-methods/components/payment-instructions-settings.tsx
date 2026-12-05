"use client";

import { useId, useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SelfHelpBlocked } from "@/components/feedback/self-help-blocked";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { type Instruction, TEXT_MAX } from "../schemas/payment-methods.schema";
import { setPaymentInstructionsAction } from "../server/payment-methods.actions";
import { MethodName, useMethodProblem } from "./shared";

/** Interac has its own steps and deposit email (FR-TEN-02 BR-3); the other methods get the organization's words. */
const METHODS = ["CHEQUE", "CASH", "BANK_TRANSFER", "OTHER"] as const;
type Written = (typeof METHODS)[number];

/**
 * FR-TEN-03 BR-7: what the tenants read beside each payment method (who a cheque is payable to, where to drop it), in
 * French and English. One small form per method, saved on its own.
 */
export function PaymentInstructionsSettings({ instructions }: { instructions: Instruction[] }) {
  const t = useTranslations("payments.methods.instructions");
  return (
    <Card aria-labelledby="payment-instructions">
      <CardHeader>
        <CardTitle id="payment-instructions">{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {METHODS.map((method) => (
          <MethodForm key={method} method={method} instruction={instructions.find((one) => one.method === method)} />
        ))}
      </CardContent>
    </Card>
  );
}

function MethodForm({ method, instruction }: { method: Written; instruction: Instruction | undefined }) {
  const t = useTranslations("payments.methods.instructions");
  const problem = useMethodProblem();
  const [error, setError] = useState<string | undefined>();
  const [selfHelp, setSelfHelp] = useState(false);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const ids = { fr: useId(), en: useId() };
  return (
    <form
      action={(form) =>
        start(async () => {
          const outcome = await setPaymentInstructionsAction(form);
          setSelfHelp(outcome.status === "refused" && outcome.selfHelp === true);
          const said = problem(outcome);
          setError(said);
          setSaved(!said);
        })
      }
      className="grid gap-2 rounded-md border p-3"
    >
      <input type="hidden" name="method" value={method} />
      <h3 className="font-medium">
        <MethodName method={method} />
      </h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={ids.fr}>{t("french")}</Label>
          <Textarea
            id={ids.fr}
            name="textFr"
            rows={2}
            maxLength={TEXT_MAX}
            defaultValue={instruction?.textFr ?? ""}
            placeholder={t(`placeholders.${method}`)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={ids.en}>{t("english")}</Label>
          <Textarea id={ids.en} name="textEn" rows={2} maxLength={TEXT_MAX} defaultValue={instruction?.textEn ?? ""} />
        </div>
      </div>
      {selfHelp ? <SelfHelpBlocked /> : null}
      {error && !selfHelp ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      {saved ? (
        <Callout tone="success" role="status">
          {t("saved")}
        </Callout>
      ) : null}
      <div>
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}
