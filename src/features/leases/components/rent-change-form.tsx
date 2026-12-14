"use client";

import { useRef, useState, useTransition } from "react";

import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SuccessToast } from "@/components/feedback/success-toast";
import { CONTROL } from "@/components/forms/control";
import { FormField } from "@/components/forms/form-field";
import { RuleChip } from "@/components/legal/rule-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCalendarDate } from "@/lib/dates";

import { RENT_CHANGE_SOURCES, type RentChangePreview, rentChangeProblem } from "../schemas/schedule.schema";
import { previewRentChangeAction, recordRentChangeAction } from "../server/schedule.actions";

function newKey(): string {
  return crypto.randomUUID();
}

/**
 * FR-LEDG-02 BR-9 and section 6: the landlord records a new rent (TAL decision or agreement) from the first day of a
 * period. "Voir l'effet" says how many planned rents change before anything is saved; the tenants are told once it is.
 */
export function RentChangeForm({ leaseId }: { leaseId: string }) {
  const t = useTranslations("leases.schedule.change");
  const locale = useLocale();
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [key, setKey] = useState(newKey);
  const [preview, setPreview] = useState<RentChangePreview>();
  const [problem, setProblem] = useState<string>();
  const [invalidField, setInvalidField] = useState<"effectiveFrom" | "rent" | "source">();
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const money = (cents: number) => format.number(cents / 100, { style: "currency", currency: "CAD" });

  function record() {
    if (!form.current) return;
    const data = new FormData(form.current);
    start(async () => {
      const outcome = await recordRentChangeAction(leaseId, key, data);
      setInvalidField(outcome.status === "invalid" && "field" in outcome ? outcome.field : undefined);
      if (outcome.status === "done") {
        setOpen(false);
        setPreview(undefined);
        setKey(newKey());
        setDone(true);
      }
      setProblem(rentChangeProblem(outcome));
    });
  }

  if (!open) {
    return (
      <div className="grid justify-items-start gap-2">
        {done ? <SuccessToast message={t("done")} /> : null}
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setOpen(true);
            setDone(false);
            setProblem(undefined);
            setInvalidField(undefined);
          }}
        >
          {t("open")}
        </Button>
      </div>
    );
  }

  return (
    <form
      ref={form}
      className="grid gap-3 rounded-md border p-3 sm:grid-cols-3"
      onChange={() => {
        setPreview(undefined);
        setProblem(undefined);
        setInvalidField(undefined);
      }}
      action={(data) =>
        start(async () => {
          const outcome = await previewRentChangeAction(leaseId, data);
          setInvalidField(outcome.status === "invalid" && "field" in outcome ? outcome.field : undefined);
          setPreview(outcome.status === "preview" ? outcome.preview : undefined);
          setProblem(rentChangeProblem(outcome));
        })
      }
    >
      <h3 className="flex flex-wrap items-center gap-2 font-medium sm:col-span-3">
        {t("title")}
        <RuleChip rule="renewalNotice" />
      </h3>
      <p className="text-muted-foreground text-xs sm:col-span-3">{t("hint")}</p>
      <FormField label={t("effectiveFrom")} error={invalidField === "effectiveFrom" ? t("invalid.date") : undefined}>
        <Input name="effectiveFrom" type="date" required />
      </FormField>
      <FormField label={t("rent")} error={invalidField === "rent" ? t("invalid.amount") : undefined}>
        <Input name="rent" inputMode="decimal" required />
      </FormField>
      <FormField label={t("source")} error={invalidField === "source" ? t("invalid.source") : undefined}>
        <select name="source" defaultValue="TAL_DECISION" className={CONTROL}>
          {RENT_CHANGE_SOURCES.map((source) => (
            <option key={source} value={source}>
              {t(`sources.${source}`)}
            </option>
          ))}
        </select>
      </FormField>
      {problem && !invalidField ? (
        <div className="sm:col-span-3">
          <Callout tone="danger">{t(problem as never)}</Callout>
        </div>
      ) : null}
      {preview ? (
        <div className="grid gap-1 text-sm sm:col-span-3" data-testid="rent-change-preview">
          <p>
            {t("previewText", {
              count: preview.lines,
              from: money(preview.fromCents),
              to: money(preview.toCents),
              date: formatCalendarDate(preview.effectiveFrom, locale),
            })}
          </p>
          <p className="text-muted-foreground text-xs">
            {t("tenantsTold", {
              date: formatCalendarDate(preview.effectiveFrom, locale),
              amount: money(preview.toCents),
            })}
          </p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2 sm:col-span-3">
        <Button type="submit" variant="outline" pending={pending}>
          {t("preview")}
        </Button>
        <Button type="button" disabled={pending || !preview} onClick={record}>
          {t("confirm")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setPreview(undefined);
            setProblem(undefined);
            setInvalidField(undefined);
          }}
        >
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
