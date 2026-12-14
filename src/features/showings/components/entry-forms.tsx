"use client";

import { type ReactNode, useId, useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { LegalDisclaimer } from "@/components/legal/legal-disclaimer";
import type { KnownRule } from "@/components/legal/rule-chip";
import { RuleChip } from "@/components/legal/rule-chip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

import {
  ACTIONS_MAX,
  DAYS_MAX,
  NATURE_MAX,
  NOTE_MAX,
  NOTICE_TYPES,
  REASON_MAX,
  WHO_MAX,
} from "../schemas/entries.schema";
import { refusalMessage, type ShowingOutcome, showingProblem } from "../schemas/showings.schema";
import { recordUrgentAction, sendMajorWorkAction, sendNoticeAction } from "../server/entries.actions";

type Submit = (unitId: string, form: FormData) => Promise<ShowingOutcome>;

/** One dialog around one short form: it closes on success and says why on a refusal, in the core's own words. */
function FormDialog({
  unitId,
  open,
  onOpenChange,
  title,
  description,
  submit,
  submitLabel,
  action,
  legalRule,
  children,
}: {
  unitId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  submit: string;
  submitLabel: string;
  action: Submit;
  legalRule?: KnownRule;
  children: (id: string) => ReactNode;
}) {
  const t = useTranslations("showings");
  const id = useId();
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState<ShowingOutcome>();
  const key = problem ? showingProblem(problem) : undefined;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-label={submit}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
          <div>
            {legalRule ? <RuleChip rule={legalRule} /> : null}
            <LegalDisclaimer variant="draft" />
          </div>
        </DialogHeader>
        <form
          className="grid gap-3"
          action={(data) =>
            start(async () => {
              const outcome = await action(unitId, data);
              setProblem(outcome);
              if (outcome.status === "done") onOpenChange(false);
            })
          }
        >
          {key ? (
            <Callout tone="danger" role="alert">
              {refusalMessage(problem as ShowingOutcome) ?? t(`problems.${key}` as never)}
            </Callout>
          ) : null}
          {children(id)}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" pending={pending}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 text-sm">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint ? <span className="text-muted-foreground text-xs">{hint}</span> : null}
    </div>
  );
}

type DialogProps = { unitId: string; open: boolean; onOpenChange: (open: boolean) => void };

export function NoticeDialog(props: DialogProps) {
  const t = useTranslations("showings.entries.notice");
  const types = useTranslations("showings.entries.type");
  return (
    <FormDialog
      {...props}
      title={t("title")}
      description={t("description")}
      submit={t("title")}
      submitLabel={t("submit")}
      action={sendNoticeAction}
      legalRule="entryNotice"
    >
      {(id) => (
        <>
          <Field id={`${id}-type`} label={t("type")}>
            <NativeSelect id={`${id}-type`} name="type" defaultValue="INSPECTION" className="w-full">
              {NOTICE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {types(type)}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field id={`${id}-reason`} label={t("reason")}>
            <Input id={`${id}-reason`} name="reason" maxLength={REASON_MAX} required placeholder={t("reasonExample")} />
          </Field>
          <Field id={`${id}-who`} label={t("who")}>
            <Input id={`${id}-who`} name="who" maxLength={WHO_MAX} required placeholder={t("whoExample")} />
          </Field>
          <Field id={`${id}-date`} label={t("date")}>
            <Input id={`${id}-date`} type="date" name="date" required />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field id={`${id}-start`} label={t("start")}>
              <Input id={`${id}-start`} type="time" name="startTime" defaultValue="10:00" required />
            </Field>
            <Field id={`${id}-end`} label={t("end")}>
              <Input id={`${id}-end`} type="time" name="endTime" defaultValue="12:00" required />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="landlordPresent" /> {t("present")}
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="askTenantAgreement" className="mt-1" />
            <span className="grid gap-0.5">
              {t("ask")}
              <span className="text-muted-foreground text-xs">{t("askHint")}</span>
            </span>
          </label>
        </>
      )}
    </FormDialog>
  );
}

export function UrgentDialog(props: DialogProps) {
  const t = useTranslations("showings.entries.urgent");
  return (
    <FormDialog
      {...props}
      title={t("title")}
      description={t("description")}
      submit={t("title")}
      submitLabel={t("submit")}
      action={recordUrgentAction}
      legalRule="urgentEntry"
    >
      {(id) => (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field id={`${id}-date`} label={t("date")}>
              <Input id={`${id}-date`} type="date" name="date" required />
            </Field>
            <Field id={`${id}-time`} label={t("time")}>
              <Input id={`${id}-time`} type="time" name="time" required />
            </Field>
          </div>
          <Field id={`${id}-reason`} label={t("reason")}>
            <Textarea id={`${id}-reason`} name="reason" maxLength={REASON_MAX} rows={3} required />
          </Field>
          <Field id={`${id}-actions`} label={t("actions")}>
            <Textarea id={`${id}-actions`} name="actions" maxLength={ACTIONS_MAX} rows={3} required />
          </Field>
        </>
      )}
    </FormDialog>
  );
}

export function MajorWorkDialog(props: DialogProps) {
  const t = useTranslations("showings.entries.works");
  return (
    <FormDialog
      {...props}
      title={t("title")}
      description={t("description")}
      submit={t("title")}
      submitLabel={t("submit")}
      action={sendMajorWorkAction}
      legalRule="majorWork"
    >
      {(id) => (
        <>
          <Field id={`${id}-nature`} label={t("nature")}>
            <Textarea id={`${id}-nature`} name="nature" maxLength={NATURE_MAX} rows={3} required />
          </Field>
          <Field id={`${id}-start`} label={t("startDate")}>
            <Input id={`${id}-start`} type="date" name="startDate" required />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field id={`${id}-days`} label={t("expectedDays")}>
              <Input
                id={`${id}-days`}
                type="number"
                name="expectedDays"
                min={1}
                max={DAYS_MAX}
                defaultValue={5}
                required
              />
            </Field>
            <Field id={`${id}-away`} label={t("evacuationDays")} hint={t("evacuationHint")}>
              <Input
                id={`${id}-away`}
                type="number"
                name="evacuationDays"
                min={0}
                max={DAYS_MAX}
                defaultValue={0}
                required
              />
            </Field>
          </div>
          <Field id={`${id}-compensation`} label={t("compensation")}>
            <Input id={`${id}-compensation`} name="compensation" maxLength={NOTE_MAX} />
          </Field>
          <Field id={`${id}-conditions`} label={t("conditions")}>
            <Input id={`${id}-conditions`} name="conditions" maxLength={NOTE_MAX} />
          </Field>
        </>
      )}
    </FormDialog>
  );
}
