"use client";

import { useActionState } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SuccessToast } from "@/components/feedback/success-toast";
import { CONTROL } from "@/components/forms/control";
import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { useKeptForm } from "@/components/forms/kept-form";
import { RuleChip } from "@/components/legal/rule-chip";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/info-tip";
import type { HelpKey } from "@/lib/help-keys";

import type { Lease } from "../schemas/leases.schema";
import {
  APPLIANCE_KEYS,
  COST_KEYS,
  EXTRA_ROWS,
  FURNITURE_KEYS,
  HEATING_SOURCES,
  type LeaseFormView,
  OTHER_LANDLORDS,
} from "../schemas/tal-form.schema";
import { saveTalFormAction, type TalFormState } from "../server/tal-form.actions";

const LOCKED = ["OUT_FOR_SIGNATURE", "SIGNED", "ACTIVE", "RECORDED", "ENDED", "CANCELLED"];

type Translate = ReturnType<typeof useTranslations>;
type FieldError = (name: string) => string | undefined;

function Text({
  name,
  label,
  value,
  wide,
  error,
}: {
  name: string;
  label: string;
  value?: string | null;
  wide?: boolean;
  error?: string;
}) {
  return (
    <FormField label={label} error={error} className={wide ? "sm:col-span-2" : undefined}>
      <input name={name} defaultValue={value ?? ""} className={CONTROL} />
    </FormField>
  );
}

function answerOf(value?: boolean | null): string {
  if (value === null || value === undefined) return "";
  return value ? "yes" : "no";
}

function YesNo({
  name,
  label,
  value,
  t,
  error,
}: {
  name: string;
  label: string;
  value?: boolean | null;
  t: Translate;
  error?: string;
}) {
  const current = answerOf(value);
  return (
    <FormField label={label} error={error}>
      <select name={name} defaultValue={current} className={CONTROL}>
        <option value="">{t("unanswered")}</option>
        <option value="yes">{t("yes")}</option>
        <option value="no">{t("no")}</option>
      </select>
    </FormField>
  );
}

function Section({ title, help, children }: { title: string; help?: HelpKey; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-3 rounded-md border p-3">
      <legend className="flex items-center px-1 text-sm font-medium">
        {title}
        {help ? <InfoTip help={help} term={title} /> : null}
      </legend>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function Landlord({
  contact,
  prefix,
  title,
  t,
}: {
  contact: LeaseFormView["form"]["landlord"];
  prefix: string;
  title: string;
  t: Translate;
}) {
  const l = contact;
  return (
    <Section title={title}>
      <Text name={`${prefix}Name`} label={t("lName")} value={l?.name} wide />
      <Text name={`${prefix}Street`} label={t("lStreet")} value={l?.address?.street} />
      <Text name={`${prefix}Unit`} label={t("lUnit")} value={l?.address?.unit} />
      <Text name={`${prefix}City`} label={t("lCity")} value={l?.address?.city} />
      <Text name={`${prefix}Postal`} label={t("lPostal")} value={l?.address?.postalCode} />
      <Text name={`${prefix}Phone`} label={t("lPhone")} value={l?.phone} />
      <Text name={`${prefix}OtherPhone`} label={t("lOtherPhone")} value={l?.otherPhone} />
      <Text name={`${prefix}Email`} label={t("lEmail")} value={l?.email} />
      <Text name={`${prefix}Rep`} label={t("lRep")} value={l?.representedBy} />
    </Section>
  );
}

function Place({
  prefix,
  label,
  place,
  t,
  fieldError,
}: {
  prefix: string;
  label: string;
  place?: { count: number; where?: string | null } | null;
  t: Translate;
  fieldError: FieldError;
}) {
  return (
    <>
      <Text
        name={`${prefix}Count`}
        label={`${label} - ${t("places")}`}
        value={place ? String(place.count) : ""}
        error={fieldError(`${prefix}Count`)}
      />
      <Text name={`${prefix}Where`} label={`${label} - ${t("where")}`} value={place?.where} />
    </>
  );
}

function Dwelling({ form, t, fieldError }: { form: LeaseFormView["form"]; t: Translate; fieldError: FieldError }) {
  const d = form.dwelling;
  return (
    <Section title={t("dwelling")}>
      <Text
        name="rooms"
        label={t("rooms")}
        value={d?.rooms === null || d?.rooms === undefined ? "" : String(d.rooms)}
        error={fieldError("rooms")}
      />
      <YesNo name="habitationOnly" label={t("habitationOnly")} value={d?.habitationOnly} t={t} />
      <Text name="mixedUse" label={t("mixedUse")} value={d?.mixedUse} wide />
      <YesNo name="condo" label={t("condo")} value={d?.condo} t={t} />
      <Place prefix="outdoor" label={t("outdoor")} place={d?.parkingOutdoor} t={t} fieldError={fieldError} />
      <Place prefix="indoor" label={t("indoor")} place={d?.parkingIndoor} t={t} fieldError={fieldError} />
      <Place prefix="storage" label={t("storage")} place={d?.storage} t={t} fieldError={fieldError} />
      <Text name="otherAccessories" label={t("otherAccessories")} value={d?.otherAccessories} wide />
      <YesNo name="furnished" label={t("furnished")} value={d?.furnished} t={t} />
      <fieldset className="grid gap-1 text-sm sm:col-span-2">
        <legend>{t("appliances")}</legend>
        <div className="flex flex-wrap gap-3">
          {APPLIANCE_KEYS.map((key) => (
            <label key={key} className="flex items-center gap-1">
              <input type="checkbox" name="appliances" value={key} defaultChecked={d?.appliances?.includes(key)} />
              {key}
            </label>
          ))}
        </div>
      </fieldset>
      {FURNITURE_KEYS.map((key) => (
        <Text
          key={key}
          name={`furniture_${key}`}
          label={`${t("furniture")} - ${key}`}
          value={d?.furniture?.[key] === undefined ? "" : String(d.furniture[key])}
          error={fieldError(`furniture_${key}`)}
        />
      ))}
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="smokeAlarm" defaultChecked={d?.smokeAlarmUndertaking === true} />
        {t("smokeAlarm")}
      </label>
    </Section>
  );
}

function Services({ form, t, fieldError }: { form: LeaseFormView["form"]; t: Translate; fieldError: FieldError }) {
  const s = form.services;
  const rent = form.rent;
  return (
    <>
      <Section title={t("rent")}>
        <FormField label={t("period")}>
          <select name="period" defaultValue={rent?.period ?? "MONTH"} className={CONTROL}>
            <option value="MONTH">{t("month")}</option>
            <option value="WEEK">{t("week")}</option>
          </select>
        </FormField>
        <Text
          name="servicesCost"
          label={t("servicesCost")}
          value={rent?.servicesCents ? String(rent.servicesCents / 100) : ""}
          error={fieldError("servicesCost")}
        />
        <YesNo name="subsidy" label={t("subsidy")} value={rent?.subsidy} t={t} />
        <Text name="subsidyNote" label={t("subsidyNote")} value={rent?.subsidyNote} />
        <Text name="paymentPlace" label={t("paymentPlace")} value={rent?.paymentPlace} wide />
      </Section>
      <Section title={t("services")}>
        {COST_KEYS.map((key) => (
          <FormField key={key} label={`${key} - ${t("cost")}`}>
            <select name={`cost_${key}`} defaultValue={s?.costs?.[key] ?? ""} className={CONTROL}>
              <option value="">{t("unanswered")}</option>
              <option value="LANDLORD">{t("landlordPays")}</option>
              <option value="TENANT">{t("tenantPays")}</option>
            </select>
          </FormField>
        ))}
        <FormField label={t("heatingSource")}>
          <select name="heatingSource" defaultValue={s?.heatingSource ?? ""} className={CONTROL}>
            <option value="">{t("unanswered")}</option>
            {HEATING_SOURCES.map((key) => (
              <option key={key} value={key}>
                {t(key)}
              </option>
            ))}
          </select>
        </FormField>
        {(["smokeFree", "landAccess", "pets"] as const).map((key) => (
          <div key={key} className="grid gap-1 sm:col-span-2 sm:grid-cols-2">
            <YesNo name={key} label={t(key)} value={s?.[key]?.enabled} t={t} />
            <Text name={`${key}Note`} label={`${t(key)} - ${t("note")}`} value={s?.[key]?.note} />
          </div>
        ))}
        <Text name="careName" label={`${t("caretaker")} - ${t("careName")}`} value={s?.caretaker?.name} />
        <Text name="carePhone" label={t("carePhone")} value={s?.caretaker?.phone} />
        <Text name="careOtherPhone" label={t("careOtherPhone")} value={s?.caretaker?.otherPhone} />
        <Text name="careEmail" label={t("careEmail")} value={s?.caretaker?.email} />
        <Text name="worksBefore" label={t("worksBefore")} value={s?.worksBefore} wide />
        <Text name="worksDuring" label={t("worksDuring")} value={s?.worksDuring} wide />
      </Section>
    </>
  );
}

function Clauses({ form, t, fieldError }: { form: LeaseFormView["form"]; t: Translate; fieldError: FieldError }) {
  const f = form.clauseF;
  const g = form.clauseG;
  return (
    <>
      <Section title={t("clauseF")} help="lease.clauseF">
        <FormField label={t("fKind")}>
          <select name="fKind" defaultValue={f?.kind ?? ""} className={CONTROL}>
            <option value="">{t("fNone")}</option>
            <option value="NEW_BUILDING">{t("newBuilding")}</option>
            <option value="CHANGE_OF_USE">{t("changeOfUse")}</option>
          </select>
        </FormField>
        <Text name="fReady" label={t("fReady")} value={f?.readyOn} error={fieldError("fReady")} />
      </Section>
      <Section title={t("clauseG")} help="lease.clauseG">
        <Text name="gLastOn" label={t("gLastOn")} value={g?.lastRentOn} error={fieldError("gLastOn")} />
        <Text
          name="gLast"
          label={t("gLast")}
          value={g?.lastRentCents ? String(g.lastRentCents / 100) : ""}
          error={fieldError("gLast")}
        />
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="gSenior" defaultChecked={g?.formerSeniorResidence === true} />
          {t("gSenior")}
        </label>
        <Text
          name="gPrevious"
          label={t("gPrevious")}
          value={g?.previousRentCents ? String(g.previousRentCents / 100) : ""}
          error={fieldError("gPrevious")}
        />
        <YesNo name="unchanged" label={t("unchanged")} value={g?.unchanged} t={t} />
        <Text name="gChanges" label={t("gChanges")} value={g?.changes} wide />
      </Section>
      <Section title={t("family")}>
        <Text name="spouse" label={t("spouse")} value={form.family?.spouseName} wide />
      </Section>
      <Section title={t("extra")}>
        {Array.from({ length: EXTRA_ROWS }, (_, index) => {
          const row = form.extraServices?.[index];
          return (
            <div key={`extra-${row?.label ?? index}`} className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
              <Text name={`extraLabel_${index + 1}`} label={t("extraLabel")} value={row?.label} />
              <Text
                name={`extraCost_${index + 1}`}
                label={t("extraCost")}
                value={row ? String(row.costCents / 100) : ""}
              />
            </div>
          );
        })}
      </Section>
    </>
  );
}

function Outcome({ state }: { state: TalFormState }) {
  const t = useTranslations("leases");
  if (state === undefined) return null;
  if (state.status === "done") return <SuccessToast message={t("tal.saved")} of={state} />;
  if (state.status === "invalid") return <FormAlert of={state}>{t(`tal.invalid.${state.reason}`)}</FormAlert>;
  return (
    <FormAlert of={state}>{state.reason ? t(`refusals.${state.reason}`) : (state.message ?? t("refused"))}</FormAlert>
  );
}

/** The details the official TAL form asks beyond the terms, and what is still missing before signing (FR-LEASE-01, TAL form). */
export function TalFormPanel({ lease, view }: { lease: Lease; view: LeaseFormView }) {
  const t = useTranslations("leases.tal");
  const [state, action, pending] = useActionState(saveTalFormAction.bind(null, lease.id), undefined);
  const kept = useKeptForm(action, state);
  const locked = LOCKED.includes(lease.status);
  const invalid = state?.status === "invalid" && "field" in state ? state : undefined;
  const fieldError: FieldError = (name) =>
    invalid?.field === name
      ? t(`invalid.${invalid.reason}` as "invalid.money" | "invalid.number" | "invalid.date")
      : undefined;
  const missing = state?.status === "done" && state.view ? state.view.missing : view.missing;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {t("title")}
          <RuleChip rule="rentIncrease" />
        </CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {missing.length === 0 ? (
          <Callout tone="success">{t("complete")}</Callout>
        ) : (
          <Callout tone="warning">
            {t("missingTitle")}
            <ul className="mt-1 list-disc pl-5">
              {missing.map((code) => (
                <li key={code}>{t(`missing.${code}` as never)}</li>
              ))}
            </ul>
          </Callout>
        )}
        <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-4">
          <fieldset disabled={locked || pending} className="grid gap-4">
            <Landlord contact={view.form.landlord} prefix="l" title={t("landlord")} t={t} />
            <Landlord contact={view.form.coLandlord} prefix="c" title={t("coLandlord")} t={t} />
            {[...(view.form.otherLandlords ?? []), null].slice(0, OTHER_LANDLORDS).map((other, index) => (
              <Landlord
                // biome-ignore lint/suspicious/noArrayIndexKey: the blocks are numbered by their place
                key={index}
                contact={other}
                prefix={`o${index + 1}`}
                title={t("otherLandlord", { n: index + 3 })}
                t={t}
              />
            ))}
            <Dwelling form={view.form} t={t} fieldError={fieldError} />
            <Services form={view.form} t={t} fieldError={fieldError} />
            <Clauses form={view.form} t={t} fieldError={fieldError} />
          </fieldset>
          <Outcome state={state} />
          {locked ? null : (
            <Button type="submit" pending={pending}>
              {t("save")}
            </Button>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
