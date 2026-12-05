"use client";

import { useId, useRef, useState, useTransition } from "react";

import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SuccessToast } from "@/components/feedback/success-toast";
import { CONTROL } from "@/components/forms/control";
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
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const money = (cents: number) => format.number(cents / 100, { style: "currency", currency: "CAD" });

  function record() {
    if (!form.current) return;
    const data = new FormData(form.current);
    start(async () => {
      const outcome = await recordRentChangeAction(leaseId, key, data);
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
      onChange={() => setPreview(undefined)}
      action={(data) =>
        start(async () => {
          const outcome = await previewRentChangeAction(leaseId, data);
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
      <label htmlFor={`${id}-from`} className="grid gap-1 text-sm">
        {t("effectiveFrom")}
        <Input id={`${id}-from`} name="effectiveFrom" type="date" required />
      </label>
      <label htmlFor={`${id}-rent`} className="grid gap-1 text-sm">
        {t("rent")}
        <Input id={`${id}-rent`} name="rent" inputMode="decimal" required />
      </label>
      <label htmlFor={`${id}-source`} className="grid gap-1 text-sm">
        {t("source")}
        <select id={`${id}-source`} name="source" defaultValue="TAL_DECISION" className={CONTROL}>
          {RENT_CHANGE_SOURCES.map((source) => (
            <option key={source} value={source}>
              {t(`sources.${source}`)}
            </option>
          ))}
        </select>
      </label>
      {problem ? (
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
        <Button type="submit" variant="outline" disabled={pending}>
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
          }}
        >
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
