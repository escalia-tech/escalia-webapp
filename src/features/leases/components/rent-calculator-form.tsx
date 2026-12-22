"use client";

import { useId, useRef, useState, useTransition } from "react";

import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { ConfirmAction } from "@/components/feedback/confirm-action";
import { SuccessToast } from "@/components/feedback/success-toast";
import { CurrencyInput } from "@/components/forms/currency-input";
import { LegalDisclaimer } from "@/components/legal/legal-disclaimer";
import { RuleChip } from "@/components/legal/rule-chip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCalendarDate } from "@/lib/dates";

import {
  type CalculatorOutcome,
  type CalculatorUnit,
  EXPENSES,
  type RentCalculationResult,
  type RentUnitResult,
  type SavedRentCalculation,
  shownLines,
} from "../schemas/rent-calculator.schema";
import {
  computeRentIncreaseAction,
  saveRentCalculationAction,
  shareRentCalculationAction,
} from "../server/rent-calculator.actions";
import { type BatchRow, RenewalNoticeBatch } from "./renewal-notice-batch";

const NOTICE_TONE: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  VALID: "secondary",
  TOO_EARLY: "outline",
  LATE_RENEWED_AS_IS: "destructive",
};

/**
 * FR-REN-02: the landlord enters the building's amounts once, the core applies the TAL 2026 method to every unit, and
 * the result can be saved and shared with the tenants as a PDF. The page never computes a figure; the disclaimer of
 * FR-ARR-05 stays next to every result.
 */
export function RentCalculatorForm({
  buildingId,
  units,
  today,
}: {
  buildingId: string;
  units: CalculatorUnit[];
  today: string;
}) {
  const t = useTranslations("payments.rentCalculator");
  const locale = useLocale();
  const format = useFormatter();
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [workRows, setWorkRows] = useState(1);
  const [result, setResult] = useState<RentCalculationResult>();
  const [saved, setSaved] = useState<SavedRentCalculation>();
  const [problem, setProblem] = useState<string>();
  const [shared, setShared] = useState(false);
  const [pending, start] = useTransition();
  const money = (cents: number) => format.number(cents / 100, { style: "currency", currency: "CAD" });
  const labelOf = new Map(units.map((unit) => [unit.unitId, unit.label]));

  function settle(outcome: CalculatorOutcome) {
    if (outcome.status === "computed") {
      setResult(outcome.result);
      setProblem(undefined);
    } else if (outcome.status === "saved") {
      setResult(outcome.saved.result);
      setSaved(outcome.saved);
      setProblem(undefined);
    } else if (outcome.status === "invalid") {
      setProblem(t(`problems.${outcome.reason}`));
      form.current?.querySelector<HTMLElement>(`[name="${CSS.escape(outcome.field)}"]`)?.focus();
    } else {
      setProblem(outcome.message ?? t("problems.refused"));
    }
  }

  function save() {
    if (!form.current) return;
    const data = new FormData(form.current);
    start(async () => settle(await saveRentCalculationAction(buildingId, units, workRows, data)));
  }

  function share() {
    if (!saved) return;
    start(async () => {
      const outcome = await shareRentCalculationAction(saved.id);
      settle(outcome);
      if (outcome.status === "saved") setShared(true);
    });
  }

  const reset = () => {
    setResult(undefined);
    setSaved(undefined);
    setShared(false);
  };

  const batchRows: BatchRow[] = saved
    ? saved.result.units.flatMap((unit) => {
        const leaseId = units.find((one) => one.unitId === unit.unitId)?.leaseId;
        const current = units.find((one) => one.unitId === unit.unitId)?.rentCents;
        return unit.proposal && leaseId && current && unit.noticeStatus !== "TOO_EARLY"
          ? [
              {
                leaseId,
                unitLabel: labelOf.get(unit.unitId) ?? unit.unitId,
                currentRentCents: current,
                proposedRentCents: unit.proposal.newRentCents,
              },
            ]
          : [];
      })
    : [];

  return (
    <>
      <LegalDisclaimer variant="draft" />
      <form
        ref={form}
        className="grid gap-4"
        onChange={reset}
        onSubmit={(event) => {
          // Not a form action: React would clear the amounts after "Calculer", and "Enregistrer" would then save blanks.
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          start(async () => settle(await computeRentIncreaseAction(buildingId, units, workRows, data)));
        }}
      >
        <p className="text-muted-foreground text-sm">{t("hint")}</p>

        <fieldset className="grid gap-3 sm:grid-cols-3">
          <legend className="mb-2 text-sm font-medium">{t("notice.legend")}</legend>
          <label htmlFor={`${id}-notice`} className="grid gap-1 text-sm">
            {t("notice.date")}
            <Input id={`${id}-notice`} name="targetNoticeSendDate" type="date" defaultValue={today} required />
          </label>
          <p className="text-muted-foreground text-xs sm:col-span-2 sm:self-end">{t("notice.hint")}</p>
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">{t("expenses.legend")}</legend>
          <p className="text-muted-foreground text-xs">{t("expenses.hint")}</p>
          <Table>
            <caption className="sr-only">{t("expenses.legend")}</caption>
            <TableHeader>
              <TableRow>
                <TableHead>{t("expenses.item")}</TableHead>
                <TableHead>{t("expenses.previous")}</TableHead>
                <TableHead>{t("expenses.current")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {EXPENSES.map((key) => (
                <TableRow key={key}>
                  <TableCell className="font-medium">{t(`expenses.${key}`)}</TableCell>
                  <TableCell>
                    <CurrencyInput
                      name={`${key}.previous`}
                      aria-label={`${t(`expenses.${key}`)} · ${t("expenses.previous")}`}
                    />
                  </TableCell>
                  <TableCell>
                    <CurrencyInput
                      name={`${key}.current`}
                      aria-label={`${t(`expenses.${key}`)} · ${t("expenses.current")}`}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </fieldset>

        <details className="rounded-md border p-3">
          <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">{t("more.summary")}</summary>
          <div className="grid gap-3 pt-2">
            <div className="grid gap-3 sm:grid-cols-2">
              <label htmlFor={`${id}-nonres`} className="grid gap-1 text-sm">
                {t("more.nonResidential")}
                <CurrencyInput id={`${id}-nonres`} name="nonResidential" placeholder="0" />
              </label>
              <label htmlFor={`${id}-other`} className="grid gap-1 text-sm">
                {t("more.otherRevenue")}
                <CurrencyInput id={`${id}-other`} name="otherRevenue" placeholder="0" />
              </label>
            </div>
            <p className="text-sm font-medium">{t("more.work")}</p>
            <p className="text-muted-foreground text-xs">{t("more.workHint")}</p>
            {Array.from({ length: workRows }, (_, row) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows are only ever appended
              <div key={row} className="grid gap-2 sm:grid-cols-4">
                <Input
                  name={`buildingWork.${row}.description`}
                  aria-label={t("more.description")}
                  placeholder={t("more.description")}
                />
                <CurrencyInput
                  name={`buildingWork.${row}.gross`}
                  aria-label={t("more.gross")}
                  placeholder={t("more.gross")}
                />
                <CurrencyInput
                  name={`buildingWork.${row}.subsidies`}
                  aria-label={t("more.subsidies")}
                  placeholder={t("more.subsidies")}
                />
                <CurrencyInput
                  name={`buildingWork.${row}.loan`}
                  aria-label={t("more.loan")}
                  placeholder={t("more.loan")}
                />
              </div>
            ))}
            <div>
              <Button type="button" variant="outline" size="sm" onClick={() => setWorkRows((rows) => rows + 1)}>
                {t("more.addWork")}
              </Button>
            </div>
          </div>
        </details>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">{t("units.legend")}</legend>
          <p className="text-muted-foreground text-xs">{t("units.hint")}</p>
          <ul className="grid gap-2">
            {units.map((unit) => {
              const name = `unit.${unit.unitId}`;
              const ids = `${id}-${unit.unitId}`;
              return (
                <li key={unit.unitId} className="grid gap-2 rounded-md border p-3 sm:grid-cols-4">
                  <span className="text-sm font-medium sm:col-span-4">{unit.label}</span>
                  <fieldset className="grid gap-1 text-sm">
                    <legend>{t("units.occupancy")}</legend>
                    <RadioGroup
                      name={`${name}.occupancy`}
                      defaultValue={unit.leased ? "RENTED" : "VACANT"}
                      aria-label={t("units.occupancy")}
                      className="grid gap-1"
                    >
                      {(["RENTED", "VACANT", "OWNER_OCCUPIED"] as const).map((occupancy) => (
                        <div
                          key={occupancy}
                          className="flex min-h-11 items-center gap-2 rounded-md border px-2 text-sm"
                        >
                          <RadioGroupItem
                            id={`${ids}-occupancy-${occupancy}`}
                            value={occupancy}
                            aria-label={t(`occupancy.${occupancy}`)}
                          />
                          {t(`occupancy.${occupancy}`)}
                        </div>
                      ))}
                    </RadioGroup>
                  </fieldset>
                  <label htmlFor={`${ids}-rent`} className="grid gap-1 text-sm">
                    {t("units.rent")}
                    <CurrencyInput
                      id={`${ids}-rent`}
                      name={`${name}.rent`}
                      defaultValue={unit.rentCents === null ? "" : (unit.rentCents / 100).toFixed(2)}
                    />
                  </label>
                  <label htmlFor={`${ids}-services`} className="grid gap-1 text-sm">
                    {t("units.services")}
                    <CurrencyInput id={`${ids}-services`} name={`${name}.services`} placeholder="0" />
                  </label>
                  <label htmlFor={`${ids}-proposedEffectiveDate`} className="grid gap-1 text-sm">
                    {t("units.proposedDate")}
                    <Input id={`${ids}-proposedEffectiveDate`} name={`${name}.proposedEffectiveDate`} type="date" />
                  </label>
                  <details className="sm:col-span-4">
                    <summary className="text-muted-foreground min-h-11 cursor-pointer content-center text-xs">
                      {t("units.more")}
                    </summary>
                    <div className="grid gap-2 pt-2 sm:grid-cols-4">
                      <label htmlFor={`${ids}-workDescription`} className="grid gap-1 text-sm">
                        {t("units.workDescription")}
                        <Input id={`${ids}-workDescription`} name={`${name}.workDescription`} />
                      </label>
                      <label htmlFor={`${ids}-work`} className="grid gap-1 text-sm">
                        {t("units.work")}
                        <Input id={`${ids}-work`} name={`${name}.work`} inputMode="decimal" placeholder="0" />
                      </label>
                      <label htmlFor={`${ids}-workSubsidies`} className="grid gap-1 text-sm">
                        {t("units.workSubsidies")}
                        <Input
                          id={`${ids}-workSubsidies`}
                          name={`${name}.workSubsidies`}
                          inputMode="decimal"
                          placeholder="0"
                        />
                      </label>
                      <label htmlFor={`${ids}-newService`} className="grid gap-1 text-sm">
                        {t("units.newService")}
                        <Input
                          id={`${ids}-newService`}
                          name={`${name}.newService`}
                          inputMode="decimal"
                          placeholder="0"
                        />
                      </label>
                      <label
                        htmlFor={`${ids}-rentChanged`}
                        className="flex min-h-11 items-center gap-2 text-sm sm:col-span-4"
                      >
                        <input
                          type="checkbox"
                          id={`${ids}-rentChanged`}
                          name={`${name}.rentChanged`}
                          className="size-4"
                        />
                        {t("units.rentChanged")}
                      </label>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        </fieldset>

        {problem ? <Callout tone="danger">{problem}</Callout> : null}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" pending={pending}>
            {t("compute")}
          </Button>
        </div>

        {result ? (
          <section aria-live="polite" className="grid gap-3" data-testid="rent-calculator-result">
            <h3 className="font-medium">{t("result.title", { cycle: result.cycle })}</h3>
            {!result.available ? (
              <Callout tone="warning">
                {t("result.missingCurrent", {
                  lines: result.missingCurrent.map((line) => t(`lines.${line}` as never)).join(", "),
                })}
              </Callout>
            ) : (
              <ul className="grid gap-3">
                {result.units
                  .filter((unit) => unit.proposal)
                  .map((unit) => (
                    <UnitResult
                      key={unit.unitId}
                      unit={unit}
                      label={labelOf.get(unit.unitId) ?? unit.unitId}
                      money={money}
                      day={(iso) => formatCalendarDate(iso, locale)}
                    />
                  ))}
              </ul>
            )}
            <Callout tone="info">{t("disclaimer")}</Callout>
            <p className="text-muted-foreground text-xs">{t("result.source", { version: result.packVersion })}</p>
            {result.available ? (
              <div className="flex flex-wrap items-center gap-2">
                {saved ? (
                  <ConfirmAction
                    trigger={
                      <Button type="button" disabled={pending || shared}>
                        {t("share.open")}
                      </Button>
                    }
                    title={t("share.title")}
                    description={t("share.description")}
                    confirmLabel={t("share.confirm")}
                    onConfirm={share}
                  />
                ) : (
                  <Button type="button" variant="outline" pending={pending} onClick={save}>
                    {t("save")}
                  </Button>
                )}
                {saved && !shared ? <SuccessToast message={t("saved")} /> : null}
                {shared ? <SuccessToast message={t("share.done")} /> : null}
              </div>
            ) : null}
          </section>
        ) : null}
      </form>
      {saved?.result.available ? (
        <RenewalNoticeBatch
          key={saved.id}
          calculationId={saved.id}
          rows={batchRows}
          sendDate={saved.input?.targetNoticeSendDate ?? today}
        />
      ) : null}
    </>
  );
}

function UnitResult({
  unit,
  label,
  money,
  day,
}: {
  unit: RentUnitResult;
  label: string;
  money: (cents: number) => string;
  day: (iso: string) => string;
}) {
  const t = useTranslations("payments.rentCalculator");
  const proposal = unit.proposal;
  if (!proposal) return null;
  return (
    <li className="grid gap-2 rounded-md border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{label}</span>
        {unit.noticeStatus ? (
          <span className="flex flex-wrap items-center gap-2">
            <Badge variant={NOTICE_TONE[unit.noticeStatus] ?? "outline"}>
              {t(`notice.status.${unit.noticeStatus}` as never)}
            </Badge>
            <RuleChip rule="renewalNotice" />
          </span>
        ) : null}
      </div>
      <p className="text-sm">
        {t("result.summary", {
          increase: money(proposal.monthlyIncreaseCents),
          rent: money(proposal.newRentCents),
          percent: proposal.effectiveIncreasePercentage ?? "—",
        })}
        {unit.renewalEffectiveDate ? ` · ${t("result.from", { date: day(unit.renewalEffectiveDate) })}` : null}
      </p>
      <Table>
        <caption className="sr-only">{t("result.caption", { unit: label })}</caption>
        <TableHeader>
          <TableRow>
            <TableHead>{t("result.line")}</TableHead>
            <TableHead className="text-right">{t("result.amount")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shownLines(proposal).map((row) => (
            <TableRow key={row.line}>
              <TableCell>{t(`lines.${row.line}`)}</TableCell>
              <TableCell className="text-right tabular-nums">{money(row.cents)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="text-muted-foreground text-xs">{t("result.rounding")}</p>
      {proposal.missingPriorYearBaseline.length > 0 ? (
        <Callout tone="warning" title={t("result.missingBaselineTitle")}>
          {t("result.missingBaseline", {
            lines: proposal.missingPriorYearBaseline.map((line) => t(`lines.${line}` as never)).join(", "),
          })}
        </Callout>
      ) : null}
      {proposal.warnings.includes("RENT_CHANGED_IN_LAST_12_MONTHS") ? (
        <Callout tone="warning" title={t("result.rentChangedTitle")}>
          {t("result.rentChanged")}
        </Callout>
      ) : null}
      {unit.sectionFStatus === "EXEMPT_FROM_TAL_FIXING" ? (
        <Callout tone="info" title={t("result.sectionFTitle")}>
          {t("result.sectionF")}
        </Callout>
      ) : null}
    </li>
  );
}
