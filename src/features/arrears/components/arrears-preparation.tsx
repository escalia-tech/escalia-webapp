"use client";

import { useId, useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SuccessToast } from "@/components/feedback/success-toast";
import { LegalDisclaimer } from "@/components/legal/legal-disclaimer";
import { RuleChip } from "@/components/legal/rule-chip";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Day, Money } from "@/features/rent-payments/components/shared";
import { Link, useRouter } from "@/i18n/navigation";

import { type DraftInstalment, paymentPlanDraft } from "../lib/payment-plan-draft";
import type { ArrearsOutcome, ArrearsPreparation as Preparation } from "../schemas/arrears.schema";
import { saveFormalDemandDraftAction, savePaymentPlanDraftAction } from "../server/arrears.actions";
import { StartEscalation } from "./arrears-workflow";

export type PreparationKind = "plan" | "demand";

function Periods({ rows }: { rows: DraftInstalment[] }) {
  return (
    <ul className="divide-y rounded-md border">
      {rows.map((row) => (
        <li key={row.dueOn} className="flex justify-between gap-4 p-3 text-sm">
          <Day day={row.dueOn} />
          <Money cents={row.amountCents} />
        </li>
      ))}
    </ul>
  );
}

function SaveDraft({ disabled = false, save }: { disabled?: boolean; save: () => Promise<ArrearsOutcome> }) {
  const t = useTranslations("payments.arrears.preparation");
  const problems = useTranslations("payments.arrears.problems");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [outcome, setOutcome] = useState<ArrearsOutcome | null>(null);
  let error: string | undefined;
  if (outcome?.status === "invalid") error = problems(outcome.reason);
  if (outcome?.status === "refused") error = outcome.message ?? problems("refused");
  return (
    <div className="grid justify-items-start gap-2">
      <Button
        type="button"
        pending={pending}
        disabled={disabled}
        onClick={() =>
          start(async () => {
            try {
              const result = await save();
              setOutcome(result);
              if (result.status === "done") router.refresh();
            } catch {
              setOutcome({ status: "refused", message: undefined });
            }
          })
        }
      >
        {t("save")}
      </Button>
      {error ? (
        <Callout tone="danger" role="alert">
          {error}
        </Callout>
      ) : null}
      {outcome?.status === "done" ? <SuccessToast message={t("saved")} of={outcome} /> : null}
    </div>
  );
}

function PlanDraft({ preparation, canStart }: { preparation: Preparation; canStart: boolean }) {
  const t = useTranslations("payments.arrears.preparation");
  const id = useId();
  const maximum = preparation.rentCharges.reduce((sum, rent) => sum + rent.amountCents, 0);
  const saved = preparation.paymentPlan?.lines;
  const [amount, setAmount] = useState(
    ((saved?.reduce((sum, row) => sum + row.amountCents, 0) ?? maximum) / 100).toFixed(2),
  );
  const [count, setCount] = useState(String(saved?.length ?? 1));
  const [first, setFirst] = useState(saved?.[0]?.dueOn ?? preparation.businessDate);
  const [editing, setEditing] = useState(false);
  const schedule =
    !editing && saved ? saved : paymentPlanDraft(amount, Number(count), first, preparation.businessDate, maximum);
  const canSave =
    schedule.length > 0 &&
    schedule[0].dueOn >= preparation.businessDate &&
    schedule.reduce((sum, line) => sum + line.amountCents, 0) <= maximum;
  return (
    <div className="grid gap-4">
      <p>{t("regularRent")}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid gap-1">
          <Label htmlFor={`${id}-amount`}>{t("planAmount")}</Label>
          <Input
            id={`${id}-amount`}
            value={amount}
            onChange={(event) => {
              setEditing(true);
              setAmount(event.target.value);
            }}
            inputMode="decimal"
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${id}-count`}>{t("instalments")}</Label>
          <Input
            id={`${id}-count`}
            value={count}
            onChange={(event) => {
              setEditing(true);
              setCount(event.target.value);
            }}
            type="number"
            min={1}
            max={12}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${id}-date`}>{t("firstInstalment")}</Label>
          <Input
            id={`${id}-date`}
            value={first}
            onChange={(event) => {
              setEditing(true);
              setFirst(event.target.value);
            }}
            type="date"
            min={preparation.businessDate}
          />
        </div>
      </div>
      {schedule.length ? <Periods rows={schedule} /> : null}
      {canSave ? null : (
        <Callout tone="warning" role="status">
          {t("invalidPlan")}
        </Callout>
      )}
      <SaveDraft
        disabled={!canSave}
        save={async () => {
          const outcome = await savePaymentPlanDraftAction(preparation.arrears.id, schedule);
          if (outcome.status === "done") setEditing(false);
          return outcome;
        }}
      />
      {canStart && !editing && canSave && preparation.paymentPlan ? (
        <StartEscalation caseId={preparation.arrears.id} kind="plan" draft={preparation.paymentPlan} />
      ) : null}
    </div>
  );
}

function DemandDraft({ preparation, canStart }: { preparation: Preparation; canStart: boolean }) {
  const t = useTranslations("payments.arrears.preparation");
  const [acknowledged, setAcknowledged] = useState(preparation.formalDemand?.acknowledgedNoReminder ?? false);
  const total = preparation.rentCharges.reduce((sum, charge) => sum + charge.amountCents, 0);
  const saved = preparation.formalDemand;
  const notesId = useId();
  const [introduction, setIntroduction] = useState(saved?.introduction ?? "");
  const [closing, setClosing] = useState(saved?.closing ?? "");
  const sameText = introduction.trim() === (saved?.introduction ?? "") && closing.trim() === (saved?.closing ?? "");
  const matches =
    saved?.lines.length === preparation.rentCharges.length &&
    saved.lines.every(
      (row, index) =>
        row.dueOn === preparation.rentCharges[index].dueOn &&
        row.amountCents === preparation.rentCharges[index].amountCents,
    );
  if (!total) return <Callout tone="info">{t("noRent")}</Callout>;
  return (
    <div className="grid gap-4">
      {preparation.formalDemand ? (
        <details className="grid gap-2">
          <summary className="cursor-pointer text-sm font-medium">{t("savedRent")}</summary>
          <Periods rows={preparation.formalDemand.lines} />
        </details>
      ) : null}
      {preparation.reminderRecorded ? null : (
        <Callout tone="warning">
          <label className="flex items-start gap-2">
            <input
              className="mt-1"
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
            />
            <span>{t("noReminder")}</span>
          </label>
        </Callout>
      )}
      {preparation.reminderRecorded || acknowledged ? (
        <>
          <p className="font-medium">
            {t("rentTotal")} <Money cents={total} />
          </p>
          <Periods rows={preparation.rentCharges} />
          <div className="grid gap-3">
            <div className="grid gap-1">
              <Label htmlFor={`${notesId}-introduction`}>{t("intro")}</Label>
              <Textarea
                id={`${notesId}-introduction`}
                value={introduction}
                maxLength={500}
                onChange={(event) => setIntroduction(event.target.value)}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor={`${notesId}-closing`}>{t("closing")}</Label>
              <Textarea
                id={`${notesId}-closing`}
                value={closing}
                maxLength={500}
                onChange={(event) => setClosing(event.target.value)}
              />
            </div>
          </div>
          <SaveDraft
            save={() =>
              saveFormalDemandDraftAction(preparation.arrears.id, acknowledged, preparation.rentCharges, {
                introduction,
                closing,
              })
            }
          />
          {canStart && matches && sameText && saved ? (
            <StartEscalation caseId={preparation.arrears.id} kind="demand" draft={saved} />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function ArrearsPreparation({
  preparation,
  kind,
  canStart,
}: {
  preparation: Preparation;
  kind: PreparationKind;
  canStart: boolean;
}) {
  const t = useTranslations("payments.arrears.preparation");
  const { arrears } = preparation;
  return (
    <div className="grid gap-4">
      <LegalDisclaimer variant="draft" />
      <Card>
        <CardHeader>
          <CardTitle>{t("caseTitle", { unit: arrears.unitLabel })}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p>{arrears.tenantNames.join(", ")}</p>
          <p className="text-sm">
            {t("balance")} <Money cents={arrears.amountDue.amountCents} />
            {arrears.overThreeWeeks ? (
              <span className="ml-2">
                <RuleChip rule="arrearsTermination" />
              </span>
            ) : null}
          </p>
          {kind === "plan" ? (
            <PlanDraft preparation={preparation} canStart={canStart} />
          ) : (
            <DemandDraft preparation={preparation} canStart={canStart} />
          )}
          <Link href={`/leases/${arrears.leaseId}#money`} className="text-sm underline">
            {t("openLedger")}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
