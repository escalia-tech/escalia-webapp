"use client";

import { type ReactNode, useActionState, useEffect, useMemo, useState } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { useKeptForm } from "@/components/forms/kept-form";
import { LegalDisclaimer } from "@/components/legal/legal-disclaimer";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "@/i18n/navigation";

import { placeOf } from "../lib/repair-media";
import {
  type IntakeField,
  needsEmergencyGuidance,
  REPAIR_VISITOR_MAX,
  type RepairAction,
  type RepairLocation,
  type RepairSuggestion,
  type RepairUrgency,
  repairActions,
  repairCategory,
  repairUrgency,
} from "../schemas/repairs.schema";
import type { RepairFormState } from "../server/repairs.actions";
import { RepairMediaField } from "./repair-media-field";

type Submit = (previous: RepairFormState, form: FormData) => Promise<RepairFormState>;
type Suggest = (query: unknown) => Promise<RepairSuggestion | null>;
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

function IntakeSuggestion({
  category,
  location: { kind, id },
  suggest,
}: {
  category: string;
  location: RepairLocation;
  suggest: Suggest;
}) {
  const t = useTranslations("repairs.intake");
  const [suggestion, setSuggestion] = useState<RepairSuggestion | null>(null);
  useEffect(() => {
    let active = true;
    const query = kind === "UNIT" ? { category, unitId: id } : { category, commonAreaId: id };
    void suggest(query).then(
      (result) => {
        if (active) setSuggestion(result);
      },
      () => {
        if (active) setSuggestion(null);
      },
    );
    return () => {
      active = false;
    };
  }, [category, id, kind, suggest]);

  return (
    <div role="status" className="empty:-mt-4">
      {suggestion ? (
        <Callout>
          <p>{t("suggestionHint")}</p>
          <Link href={`/tenant/repairs/${suggestion.id}`} className="underline">
            {t("suggestionLink", { reference: suggestion.reference })}
          </Link>
        </Callout>
      ) : null}
    </div>
  );
}

export function RepairIntakeForm({
  locations,
  submit,
  suggestAction,
  emergencyBlock,
}: {
  locations: RepairLocation[];
  submit: Submit;
  suggestAction: Suggest;
  emergencyBlock?: ReactNode;
}) {
  const t = useTranslations("repairs");
  const [state, dispatch, pending] = useActionState(submit, idle);
  const [location, setLocation] = useState(locations.length === 1 ? `${locations[0]?.kind}:${locations[0]?.id}` : "");
  const [category, setCategory] = useState("");
  const [urgency, setUrgency] = useState("");
  const selectedLocation = locations.find((option) => `${option.kind}:${option.id}` === location);
  const [uploading, setUploading] = useState(false);
  const place = useMemo(() => (selectedLocation ? placeOf(selectedLocation) : null), [selectedLocation]);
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
        <div className={labelClass}>
          <span>{t("fields.location")}</span>
          <Combobox
            name="location"
            id="repair-location"
            value={location}
            onValueChange={setLocation}
            placeholder={t("intake.chooseLocation")}
            searchLabel={t("intake.searchLocation")}
            emptyLabel={t("intake.noLocationMatch")}
            ariaLabel={t("fields.location")}
            options={locations.map((option) => ({ value: `${option.kind}:${option.id}`, label: option.label }))}
            describedBy={fieldError("location")["aria-describedby"]}
            invalid={fieldError("location")["aria-invalid"]}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className={labelClass}>
            <span>{t("fields.category")}</span>
            <Combobox
              name="category"
              value={category}
              onValueChange={setCategory}
              placeholder={t("intake.chooseCategory")}
              searchLabel={t("intake.searchCategory")}
              emptyLabel={t("intake.noCategoryMatch")}
              ariaLabel={t("fields.category")}
              options={repairCategory.options.map((option) => ({ value: option, label: t(`category.${option}`) }))}
              describedBy={fieldError("category")["aria-describedby"]}
              invalid={fieldError("category")["aria-invalid"]}
            />
          </div>
          <fieldset className="grid gap-1 text-sm font-medium">
            <legend>{t("fields.urgency")}</legend>
            <RadioGroup
              name="urgency"
              value={urgency}
              onValueChange={setUrgency}
              aria-invalid={fieldError("urgency")["aria-invalid"]}
              className="grid gap-2"
            >
              {repairUrgency.options.map((option) => (
                <div key={option} className="flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm">
                  <RadioGroupItem value={option} aria-label={t(`urgency.${option}`)} />
                  {t(`urgency.${option}`)}
                </div>
              ))}
            </RadioGroup>
          </fieldset>
        </div>
        <div className="empty:-mt-4">
          {needsEmergencyGuidance(category, urgency) ? (
            <div className="grid gap-3">
              <Callout role="alert" tone="danger">
                {t("intake.emergency")}
              </Callout>
              {emergencyBlock}
            </div>
          ) : null}
        </div>
        {selectedLocation && category ? (
          <IntakeSuggestion
            key={`${location}:${category}`}
            category={category}
            location={selectedLocation}
            suggest={suggestAction}
          />
        ) : null}
        {selectedLocation?.kind === "UNIT" ? (
          <label className={labelClass} htmlFor="repair-room">
            {t("intake.optional", { field: t("fields.room") })}
            <Input id="repair-room" name="room" {...fieldError("room")} />
          </label>
        ) : null}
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
        {selectedLocation?.kind === "UNIT" ? (
          <>
            <label className={labelClass}>
              {t("fields.entryPermission")}
              <select
                name="entryPermission"
                className={selectClass}
                defaultValue="no"
                {...fieldError("entryPermission")}
              >
                <option value="no">{t("no")}</option>
                <option value="yes">{t("yes")}</option>
              </select>
              <span className="text-muted-foreground font-normal">{t("intake.permissionHint")}</span>
            </label>
            <label className={labelClass} htmlFor="repair-availability">
              {t("intake.optional", { field: t("fields.availability") })}
              <Input id="repair-availability" name="availability" {...fieldError("availability")} />
            </label>
            <fieldset className="grid gap-3 rounded-md border p-3" aria-describedby="repair-notes-hint">
              <legend className="px-1 text-sm font-medium">{t("notes.title")}</legend>
              <p id="repair-notes-hint" className="text-muted-foreground text-sm">
                {t("notes.hint")}
              </p>
              <label className={labelClass} htmlFor="repair-pet-notes">
                {t("intake.optional", { field: t("fields.petNotes") })}
                <Textarea id="repair-pet-notes" name="petNotes" maxLength={2000} {...fieldError("petNotes")} />
              </label>
              <label className={labelClass} htmlFor="repair-access-notes">
                {t("intake.optional", { field: t("fields.accessNotes") })}
                <Textarea
                  id="repair-access-notes"
                  name="accessNotes"
                  maxLength={2000}
                  autoComplete="off"
                  {...fieldError("accessNotes")}
                />
              </label>
            </fieldset>
          </>
        ) : null}
        {place ? <RepairMediaField key={location} place={place} onBusyChange={setUploading} /> : null}
      </fieldset>
      <Feedback state={state} />
      <Button type="submit" className="min-h-11 justify-self-start" pending={pending} disabled={uploading}>
        {t("intake.submit")}
      </Button>
    </form>
  );
}

export function RepairTransitions({
  actions,
  currentUrgency,
  requiresEntryNotice,
  entryPermission,
  availability,
}: {
  actions: { action: RepairAction; submit: Submit }[];
  currentUrgency: RepairUrgency;
  requiresEntryNotice: boolean;
  entryPermission: boolean;
  availability?: string | null;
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
      {chosen ? (
        <TransitionForm
          key={chosen.action}
          {...chosen}
          currentUrgency={currentUrgency}
          requiresEntryNotice={requiresEntryNotice}
          entryPermission={entryPermission}
          availability={availability}
        />
      ) : null}
    </section>
  );
}

function TransitionForm({
  action,
  submit,
  currentUrgency,
  requiresEntryNotice,
  entryPermission,
  availability,
}: {
  action: RepairAction;
  submit: Submit;
  currentUrgency: RepairUrgency;
  requiresEntryNotice: boolean;
  entryPermission: boolean;
  availability?: string | null;
}) {
  const t = useTranslations("repairs");
  const [state, dispatch, pending] = useActionState(submit, idle);
  const form = useKeptForm(dispatch, state, (value) => value.status === "done");
  const { field, required } = repairActions[action];
  const changesUrgency = action === "CHANGE_URGENCY";
  const schedulesVisit = action === "SCHEDULE";
  const urgencyInvalid = state.status === "invalid" && state.field === "urgency";
  const textInvalid = state.status === "invalid" && ((!changesUrgency && !schedulesVisit) || state.field === "note");
  const noteHint = changesUrgency ? "repair-urgency-note-hint" : undefined;
  function scheduleFieldError(field: "visitStart" | "visitEnd" | "who" | "confirmEntryNotice", hint?: string) {
    const invalid = state.status === "invalid" && state.field === field;
    return {
      "aria-invalid": invalid || undefined,
      "aria-describedby": [hint, invalid ? "repair-form-error" : undefined].filter(Boolean).join(" ") || undefined,
    };
  }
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
      {schedulesVisit && requiresEntryNotice ? (
        <>
          <LegalDisclaimer variant="draft" />
          {entryPermission ? (
            <Callout tone="info" title={t("schedule.permissionTitle")}>
              <p>{t("schedule.permissionHint")}</p>
              {availability ? <p className="mt-1 whitespace-pre-wrap">{availability}</p> : null}
            </Callout>
          ) : null}
          <p id="repair-visit-time-hint" className="text-muted-foreground text-sm">
            {t("schedule.timeHint")}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["visitStart", "visitEnd"] as const).map((field) => (
              <label className={labelClass} key={field} htmlFor={`repair-${field}`}>
                {t(`fields.${field}`)}
                <Input
                  id={`repair-${field}`}
                  name={field}
                  type="datetime-local"
                  required
                  disabled={pending}
                  {...scheduleFieldError(field, "repair-visit-time-hint")}
                />
              </label>
            ))}
          </div>
          <label className={labelClass} htmlFor="repair-visit-who">
            {t("fields.who")}
            <Input
              id="repair-visit-who"
              name="who"
              maxLength={REPAIR_VISITOR_MAX}
              required
              disabled={pending}
              {...scheduleFieldError("who")}
            />
          </label>
        </>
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
      {schedulesVisit && !requiresEntryNotice ? <input type="hidden" name="confirmEntryNotice" value="on" /> : null}
      {schedulesVisit && requiresEntryNotice ? (
        <div className="grid gap-1">
          <p id="repair-entry-notice-hint" className="text-muted-foreground text-sm">
            {t("schedule.noticeHint")}
          </p>
          <label htmlFor="repair-confirm-entry-notice" className="flex min-h-11 items-center gap-2 text-sm font-medium">
            <input
              id="repair-confirm-entry-notice"
              type="checkbox"
              name="confirmEntryNotice"
              className="accent-primary size-4 shrink-0"
              required
              disabled={pending}
              {...scheduleFieldError("confirmEntryNotice", "repair-entry-notice-hint")}
            />
            {t("schedule.confirmNotice")}
          </label>
          {entryPermission && availability?.trim() ? (
            <label htmlFor="repair-confirm-tenant-permission" className="flex min-h-11 items-start gap-2 text-sm">
              <input
                id="repair-confirm-tenant-permission"
                type="checkbox"
                name="confirmTenantPermission"
                className="accent-primary mt-1 size-4 shrink-0"
                disabled={pending}
              />
              <span>{t("schedule.confirmTenantPermission")}</span>
            </label>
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
