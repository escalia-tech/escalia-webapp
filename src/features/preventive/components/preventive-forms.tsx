"use client";

import { useActionState } from "react";

import { useFormatter, useTranslations } from "next-intl";

import { SuccessToast } from "@/components/feedback/success-toast";
import { CONTROL } from "@/components/forms/control";
import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { useKeptForm } from "@/components/forms/kept-form";
import { Button } from "@/components/ui/button";
import { SearchableFormSelect } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";

import { EQUIPMENT_TYPES, RECURRENCE_KINDS, type Recurrence, type Template } from "../schemas/preventive.schema";
import {
  addCustomTaskAction,
  addEquipmentAction,
  addRecommendedAction,
  completeOccurrenceAction,
  type PreventiveFormState,
  scheduleOccurrenceAction,
  skipOccurrenceAction,
} from "../server/preventive.actions";

function Result({ state, saved }: { state: PreventiveFormState; saved?: string }) {
  const t = useTranslations("repairs.preventive");
  return (
    <div aria-live="polite">
      {state?.status === "saved" ? <SuccessToast message={saved ?? t("saved")} of={state} /> : null}
      {state?.status === "invalid" ? <FormAlert of={state}>{t(`invalid.${state.reason}`)}</FormAlert> : null}
      {state?.status === "refused" ? <FormAlert of={state}>{state.message ?? t("refused")}</FormAlert> : null}
    </div>
  );
}

/** "Chaque année en octobre", "Tous les 6 mois": how often a task comes back. */
export function useRecurrenceText() {
  const t = useTranslations("repairs.preventive.recurrence");
  const format = useFormatter();
  return (recurrence: Recurrence) => {
    if (recurrence.kind === "EVERY_MONTHS") return t("EVERY_MONTHS", { months: recurrence.intervalMonths ?? 1 });
    if (recurrence.kind === "ONCE") return t("ONCE");
    const month = format.dateTime(new Date(Date.UTC(2027, (recurrence.month ?? 1) - 1, 15)), {
      month: "long",
      timeZone: "UTC",
    });
    return t("YEARLY_IN_MONTH", { month });
  };
}

/** "Ajouter les tâches recommandées" (FR-MNT-06 AC-1): tick the templates that apply, adjust their first date. */
export function RecommendedForm({ buildingId, templates }: { buildingId: string; templates: Template[] }) {
  const t = useTranslations("repairs.preventive");
  const recurrence = useRecurrenceText();
  const [state, action, pending] = useActionState(addRecommendedAction.bind(null, buildingId), undefined);
  const open = templates.filter((template) => !template.added);
  if (open.length === 0) return <p className="text-muted-foreground text-sm">{t("recommended.allAdded")}</p>;
  return (
    <form action={action} className="grid gap-3">
      <p className="text-muted-foreground text-sm">{t("recommended.hint")}</p>
      <ul className="grid gap-2">
        {open.map((template) => {
          const name = t(`templates.${template.code}` as Parameters<typeof t>[0]);
          return (
            <li
              key={template.code}
              className="grid gap-2 rounded-md border p-3 sm:grid-cols-[1fr_auto] sm:items-center"
            >
              <label className="flex min-h-11 items-start gap-2 text-sm">
                <input
                  className="mt-1 size-4"
                  type="checkbox"
                  name="template"
                  value={template.code}
                  defaultChecked={template.condition == null}
                  aria-label={t("recommended.pick", { task: name })}
                />
                <span>
                  <span className="font-medium">{name}</span>
                  <span className="text-muted-foreground block text-xs">
                    {[
                      recurrence(template.recurrence),
                      template.requiresUnitEntry ? t("inUnits") : null,
                      template.condition ? t(`condition.${template.condition}`) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </label>
              <input
                type="date"
                name={`firstDueOn.${template.code}`}
                defaultValue={template.suggestedFirstDueOn}
                className={CONTROL}
                aria-label={t("recommended.firstDue", { task: name })}
              />
            </li>
          );
        })}
      </ul>
      <Button className="justify-self-start" pending={pending} type="submit">
        {t("recommended.submit")}
      </Button>
      <Result state={state} />
    </form>
  );
}

/** A task the landlord writes, when the starter set does not have it. */
export function CustomTaskForm({ buildingId, today }: { buildingId: string; today: string }) {
  const t = useTranslations("repairs.preventive");
  const [state, action, pending] = useActionState(addCustomTaskAction.bind(null, buildingId), undefined);
  const kept = useKeptForm(action, state, (value) => value?.status === "saved");
  const invalid = state?.status === "invalid" ? state.reason : undefined;
  const fieldError = (reason: "title" | "date" | "interval") =>
    invalid === reason ? t(`invalid.${reason}`) : undefined;
  const fieldInvalid = invalid === "title" || invalid === "date" || invalid === "interval";
  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-3 sm:grid-cols-2">
      <FormField label={t("custom.title")} error={fieldError("title")} className="sm:col-span-2">
        <Input name="title" required maxLength={160} />
      </FormField>
      <FormField label={t("custom.firstDue")} error={fieldError("date")}>
        <Input name="firstDueOn" type="date" required defaultValue={today} />
      </FormField>
      <FormField label={t("custom.kind")}>
        <select name="kind" className={CONTROL} defaultValue="EVERY_MONTHS">
          {RECURRENCE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(`custom.kinds.${kind}`)}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label={t("custom.interval")} error={fieldError("interval")}>
        <Input name="intervalMonths" inputMode="numeric" defaultValue="12" />
      </FormField>
      <label className="flex min-h-11 items-start gap-2 text-sm sm:col-span-2">
        <input className="mt-1 size-4" type="checkbox" name="requiresUnitEntry" />
        <span>{t("custom.requiresUnitEntry")}</span>
      </label>
      <label className="flex min-h-11 items-start gap-2 text-sm sm:col-span-2">
        <input className="mt-1 size-4" type="checkbox" name="affectsServices" />
        <span>{t("custom.affectsServices")}</span>
      </label>
      <Button className="justify-self-start" pending={pending} type="submit">
        {t("custom.submit")}
      </Button>
      <Result state={fieldInvalid ? undefined : state} />
    </form>
  );
}

/** An equipment of the building or one of its units (BR-1). */
export function EquipmentForm({
  buildingId,
  today,
  units,
}: {
  buildingId: string;
  today: string;
  units: { id: string; label: string }[];
}) {
  const t = useTranslations("repairs.preventive.equipment");
  const [state, action, pending] = useActionState(addEquipmentAction.bind(null, buildingId, today), undefined);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-sm">
        {t("type")}
        <select name="type" required className={CONTROL}>
          {EQUIPMENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`types.${type}`)}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-1 text-sm">
        <span>{t("unit")}</span>
        <SearchableFormSelect
          id={`${buildingId}-equipment-unit`}
          name="unitId"
          defaultValue=""
          placeholder={t("building")}
          searchLabel={t("searchUnit")}
          emptyLabel={t("noUnitMatch")}
          ariaLabel={t("unit")}
          options={[
            { value: "", label: t("building") },
            ...units.map((unit) => ({ value: unit.id, label: unit.label })),
          ]}
        />
      </div>
      <label className="grid gap-1 text-sm">
        {t("brand")}
        <input name="brand" maxLength={120} className={CONTROL} />
      </label>
      <label className="grid gap-1 text-sm">
        {t("model")}
        <input name="model" maxLength={120} className={CONTROL} />
      </label>
      <label className="grid gap-1 text-sm">
        {t("installedOn")}
        <input name="installedOn" type="date" max={today} className={CONTROL} />
      </label>
      <label className="grid gap-1 text-sm">
        {t("life")}
        <input
          name="expectedLifeYears"
          inputMode="numeric"
          className={CONTROL}
          aria-describedby={`${buildingId}-life`}
        />
        <span id={`${buildingId}-life`} className="text-muted-foreground text-xs">
          {t("lifeHint")}
        </span>
      </label>
      <label className="grid gap-1 text-sm sm:col-span-2">
        {t("notes")}
        <textarea name="notes" maxLength={1000} rows={2} className={CONTROL} />
      </label>
      <Button className="justify-self-start" pending={pending} type="submit">
        {t("submit")}
      </Button>
      <Result state={state} />
    </form>
  );
}

/** "Planifier" (BR-6, AC-2): the visit; the core sends the entry notices and says whether to tell the building. */
export function ScheduleForm({
  occurrenceId,
  buildingId,
  dueOn,
  entersUnits,
}: {
  occurrenceId: string;
  buildingId: string;
  dueOn: string;
  entersUnits: boolean;
}) {
  const t = useTranslations("repairs.preventive.schedule");
  const [state, action, pending] = useActionState(scheduleOccurrenceAction.bind(null, occurrenceId), undefined);
  const sent = state?.status === "saved" ? t("sent", { count: state.noticesSent ?? 0 }) : undefined;
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-3">
      <label className="grid gap-1 text-sm">
        {t("date")}
        <input name="date" type="date" required defaultValue={dueOn} className={CONTROL} />
      </label>
      <label className="grid gap-1 text-sm">
        {t("start")}
        <input name="start" type="time" required defaultValue="10:00" className={CONTROL} />
      </label>
      <label className="grid gap-1 text-sm">
        {t("end")}
        <input name="end" type="time" required defaultValue="12:00" className={CONTROL} />
      </label>
      <label className="grid gap-1 text-sm sm:col-span-2">
        {t("who")}
        <input name="who" required maxLength={120} className={CONTROL} />
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input className="size-4" type="checkbox" name="landlordPresent" />
        <span>{t("landlordPresent")}</span>
      </label>
      {entersUnits ? <p className="text-muted-foreground text-xs sm:col-span-3">{t("notices")}</p> : null}
      <Button className="justify-self-start" pending={pending} type="submit">
        {t("submit")}
      </Button>
      <Result state={state} saved={sent} />
      {state?.status === "saved" && state.buildingNoticeSuggested ? (
        <p role="status" className="text-sm sm:col-span-3">
          {t("buildingNotice")}{" "}
          <Link className="underline" href={`/buildings/${buildingId}`}>
            {t("buildingNoticeLink")}
          </Link>
        </p>
      ) : null}
    </form>
  );
}

/** "Marquer comme fait" (BR-5): the core counts the next due date and says it. */
export function CompleteForm({ occurrenceId, today }: { occurrenceId: string; today: string }) {
  const t = useTranslations("repairs.preventive.complete");
  const format = useFormatter();
  const [state, action, pending] = useActionState(completeOccurrenceAction.bind(null, occurrenceId, today), undefined);
  let saved: string | undefined;
  if (state?.status === "saved") {
    saved = state.nextDueOn
      ? t("next", { date: format.dateTime(new Date(`${state.nextDueOn}T12:00:00Z`), { dateStyle: "long" }) })
      : t("last");
  }
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-3">
      <label className="grid gap-1 text-sm">
        {t("doneOn")}
        <input name="doneOn" type="date" required defaultValue={today} max={today} className={CONTROL} />
      </label>
      <label className="grid gap-1 text-sm sm:col-span-2">
        {t("doneBy")}
        <input name="doneBy" maxLength={120} className={CONTROL} />
      </label>
      <label className="grid gap-1 text-sm sm:col-span-3">
        {t("note")}
        <textarea name="note" maxLength={1000} rows={2} className={CONTROL} />
      </label>
      <Button className="justify-self-start" pending={pending} type="submit">
        {t("submit")}
      </Button>
      <Result state={state} saved={saved} />
    </form>
  );
}

export function SkipForm({ occurrenceId }: { occurrenceId: string }) {
  const t = useTranslations("repairs.preventive.skip");
  const [state, action, pending] = useActionState(skipOccurrenceAction.bind(null, occurrenceId), undefined);
  return (
    <form action={action}>
      <Button variant="outline" pending={pending} type="submit">
        {t("submit")}
      </Button>
      <Result state={state} saved={t("done")} />
    </form>
  );
}
