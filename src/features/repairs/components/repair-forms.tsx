"use client";

import { useActionState, useState } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { useKeptForm } from "@/components/forms/kept-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import {
  type IntakeField,
  needsEmergencyGuidance,
  type RepairAction,
  type RepairUrgency,
  repairActions,
  repairCategory,
  repairUrgency,
} from "../schemas/repairs.schema";
import type { RepairFormState } from "../server/repairs.actions";

type Submit = (previous: RepairFormState, form: FormData) => Promise<RepairFormState>;
const selectClass =
  "bg-background border-input focus-visible:ring-ring min-h-11 w-full rounded-md border px-3 text-sm focus-visible:ring-2";
const labelClass = "grid gap-1 text-sm font-medium";
const idle = { status: "idle" } as const;

function Feedback({ state }: { state: RepairFormState }) {
  const t = useTranslations("repairs");
  if (state.status === "idle") return null;
  if (state.status === "done") return <p role="status">{t("feedback.done")}</p>;
  return (
    <div id="repair-form-error" role="alert">
      <Callout tone="warning">
        {state.status === "invalid" && state.field
          ? t("feedback.invalidField", { field: t(`fields.${state.field}`) })
          : t(`feedback.${state.status}`)}
      </Callout>
    </div>
  );
}

export function RepairIntakeForm({ units, submit }: { units: { id: string; label: string }[]; submit: Submit }) {
  const t = useTranslations("repairs");
  const [state, dispatch, pending] = useActionState(submit, idle);
  const [category, setCategory] = useState("");
  const [urgency, setUrgency] = useState("");
  const form = useKeptForm(dispatch, state);
  function fieldError(field: IntakeField) {
    const invalid = state.status === "invalid" && state.field === field;
    return { "aria-invalid": invalid || undefined, "aria-describedby": invalid ? "repair-form-error" : undefined };
  }
  return (
    <form {...form} className="bg-card grid gap-4 rounded-lg border p-5" aria-labelledby="repair-intake-title">
      <h2 id="repair-intake-title">{t("intake.title")}</h2>
      <p className="text-muted-foreground text-sm">{t("intake.hint")}</p>
      <fieldset disabled={pending} className="grid gap-4">
        <label className={labelClass}>
          {t("fields.unitId")}
          <select
            name="unitId"
            className={selectClass}
            defaultValue={units.length === 1 ? units[0]?.id : ""}
            required
            {...fieldError("unitId")}
          >
            <option value="" disabled>
              {t("intake.chooseUnit")}
            </option>
            {units.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.label}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            {t("fields.category")}
            <select
              name="category"
              className={selectClass}
              value={category}
              onChange={(event) => setCategory(event.currentTarget.value)}
              required
              {...fieldError("category")}
            >
              <option value="" disabled>
                {t("intake.chooseCategory")}
              </option>
              {repairCategory.options.map((category) => (
                <option key={category} value={category}>
                  {t(`category.${category}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            {t("fields.urgency")}
            <select
              name="urgency"
              className={selectClass}
              value={urgency}
              onChange={(event) => setUrgency(event.currentTarget.value)}
              required
              {...fieldError("urgency")}
            >
              <option value="" disabled>
                {t("intake.chooseUrgency")}
              </option>
              {repairUrgency.options.map((urgency) => (
                <option key={urgency} value={urgency}>
                  {t(`urgency.${urgency}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div role="alert" className="empty:-mt-4">
          {needsEmergencyGuidance(category, urgency) ? <Callout tone="danger">{t("intake.emergency")}</Callout> : null}
        </div>
        <label className={labelClass} htmlFor="repair-room">
          {t("intake.optional", { field: t("fields.room") })}
          <Input id="repair-room" name="room" {...fieldError("room")} />
        </label>
        <label className={labelClass} htmlFor="repair-description">
          {t("fields.description")}
          <Textarea
            id="repair-description"
            name="description"
            required
            minLength={10}
            maxLength={2000}
            {...fieldError("description")}
          />
          <span className="text-muted-foreground font-normal">{t("intake.descriptionLength")}</span>
        </label>
        <label className={labelClass}>
          {t("fields.entryPermission")}
          <select name="entryPermission" className={selectClass} defaultValue="no" {...fieldError("entryPermission")}>
            <option value="no">{t("no")}</option>
            <option value="yes">{t("yes")}</option>
          </select>
          <span className="text-muted-foreground font-normal">{t("intake.permissionHint")}</span>
        </label>
        <label className={labelClass} htmlFor="repair-availability">
          {t("intake.optional", { field: t("fields.availability") })}
          <Input id="repair-availability" name="availability" {...fieldError("availability")} />
        </label>
      </fieldset>
      <Feedback state={state} />
      <Button type="submit" className="min-h-11 justify-self-start" pending={pending}>
        {t("intake.submit")}
      </Button>
    </form>
  );
}

export function RepairTransitions({
  actions,
  currentUrgency,
}: {
  actions: { action: RepairAction; submit: Submit }[];
  currentUrgency: RepairUrgency;
}) {
  const t = useTranslations("repairs");
  const [selected, setSelected] = useState<RepairAction | "">("");
  const chosen = actions.find(({ action }) => action === selected);
  return (
    <section className="bg-card grid gap-4 rounded-lg border p-5" aria-labelledby="repair-actions-title">
      <h2 id="repair-actions-title">{t("actions.title")}</h2>
      <label className={labelClass}>
        {t("actions.choose")}
        <select
          className={selectClass}
          value={chosen?.action ?? ""}
          onChange={(event) => setSelected(event.currentTarget.value as RepairAction | "")}
        >
          <option value="">{t("actions.placeholder")}</option>
          {actions.map(({ action }) => (
            <option key={action} value={action}>
              {t(`actions.${action}`)}
            </option>
          ))}
        </select>
      </label>
      {chosen ? <TransitionForm key={chosen.action} {...chosen} currentUrgency={currentUrgency} /> : null}
    </section>
  );
}

function TransitionForm({
  action,
  submit,
  currentUrgency,
}: {
  action: RepairAction;
  submit: Submit;
  currentUrgency: RepairUrgency;
}) {
  const t = useTranslations("repairs");
  const [state, dispatch, pending] = useActionState(submit, idle);
  const form = useKeptForm(dispatch, state, (value) => value.status === "done");
  const { field, required } = repairActions[action];
  const changesUrgency = action === "CHANGE_URGENCY";
  const urgencyInvalid = state.status === "invalid" && state.field === "urgency";
  const textInvalid = state.status === "invalid" && (!changesUrgency || state.field === "note");
  const noteHint = changesUrgency ? "repair-urgency-note-hint" : undefined;
  return (
    <form {...form} className="grid gap-3">
      {changesUrgency ? (
        <label className={labelClass}>
          {t("changeUrgency.newUrgency")}
          <select
            name="urgency"
            className={selectClass}
            defaultValue=""
            required
            disabled={pending}
            aria-invalid={urgencyInvalid || undefined}
            aria-describedby={urgencyInvalid ? "repair-form-error" : undefined}
          >
            <option value="" disabled>
              {t("intake.chooseUrgency")}
            </option>
            {repairUrgency.options
              .filter((urgency) => urgency !== currentUrgency)
              .map((urgency) => (
                <option key={urgency} value={urgency}>
                  {t(`urgency.${urgency}`)}
                </option>
              ))}
          </select>
        </label>
      ) : null}
      {field ? (
        <div className="grid gap-1">
          <label className={labelClass} htmlFor="repair-transition-text">
            {required ? t(`fields.${field}`) : t("intake.optional", { field: t(`fields.${field}`) })}
          </label>
          <Textarea
            id="repair-transition-text"
            name={field}
            required={required}
            disabled={pending}
            aria-invalid={textInvalid || undefined}
            aria-describedby={
              [noteHint, textInvalid ? "repair-form-error" : undefined].filter(Boolean).join(" ") || undefined
            }
          />
          {noteHint ? (
            <p id={noteHint} className="text-muted-foreground text-sm">
              {t("changeUrgency.noteHint")}
            </p>
          ) : null}
        </div>
      ) : null}
      <Feedback state={state} />
      <Button
        type="submit"
        className="min-h-11 justify-self-start"
        variant={action === "CANCEL" ? "destructive" : "default"}
        pending={pending}
      >
        {t(`actions.${action}`)}
      </Button>
    </form>
  );
}
