"use client";

import { useActionState } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";

import { BILLINGS, CATEGORIES, type Contractor, RENEWALS } from "../schemas/contracts.schema";
import {
  addContractAction,
  addContractorAction,
  type ContractFormState,
  endContractAction,
} from "../server/contracts.actions";

const INPUT = "border-input bg-background h-9 rounded-md border px-2 text-sm";

function Result({ state }: { state: ContractFormState }) {
  const t = useTranslations("contracts");
  return (
    <div aria-live="polite">
      {state?.status === "saved" ? <Callout tone="success">{t("saved")}</Callout> : null}
      {state?.status === "invalid" ? <Callout tone="danger">{t(`invalid.${state.reason}`)}</Callout> : null}
      {state?.status === "refused" ? <Callout tone="danger">{state.message ?? t("refused")}</Callout> : null}
    </div>
  );
}

/** The new-contract form; the contract covers the whole building. */
export function AddContractForm({
  buildingId,
  contractors,
  others,
}: {
  buildingId: string;
  contractors: Contractor[];
  others: { id: string; name: string }[];
}) {
  const t = useTranslations("contracts");
  const [state, action, pending] = useActionState(addContractAction.bind(null, buildingId), undefined);
  return (
    <form action={action} className="grid gap-3 border-t pt-4" aria-label={t("add.title")}>
      <h3 className="text-sm font-medium">{t("add.title")}</h3>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">
          {t("fields.category")}
          <select name="category" required className={INPUT}>
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {t(`category.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          {t("fields.contractor")}
          <select name="contractorId" className={INPUT} defaultValue="">
            <option value="">{t("fields.noContractor")}</option>
            {contractors.map((contractor) => (
              <option key={contractor.id} value={contractor.id}>
                {contractor.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          {t("fields.label")}
          <input name="label" maxLength={120} className={INPUT} />
        </label>
        <label className="grid gap-1 text-sm">
          {t("fields.amount")}
          <input name="amount" inputMode="decimal" required className={INPUT} />
        </label>
        <label className="grid gap-1 text-sm">
          {t("fields.billingPeriod")}
          <select name="billingPeriod" required className={INPUT} defaultValue="MONTHLY">
            {BILLINGS.map((value) => (
              <option key={value} value={value}>
                {t(`billing.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pt-6 text-sm">
          <input name="taxesIncluded" type="checkbox" />
          {t("fields.taxesIncluded")}
        </label>
        <label className="grid gap-1 text-sm">
          {t("fields.startsOn")}
          <input name="startsOn" type="date" required className={INPUT} />
        </label>
        <label className="grid gap-1 text-sm">
          {t("fields.endsOn")}
          <input name="endsOn" type="date" className={INPUT} />
        </label>
        <label className="grid gap-1 text-sm">
          {t("fields.renewalKind")}
          <select name="renewalKind" required className={INPUT} defaultValue="NONE">
            {RENEWALS.map((value) => (
              <option key={value} value={value}>
                {t(`renewal.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          {t("fields.renewalMonths")}
          <input name="renewalMonths" type="number" min={1} className={INPUT} />
        </label>
        <label className="grid gap-1 text-sm">
          {t("fields.noticeDays")}
          <input name="noticeDays" type="number" min={1} className={INPUT} />
        </label>
      </div>
      {others.length > 0 ? (
        <fieldset className="grid gap-2 rounded-md border p-3">
          <legend className="px-1 text-sm font-medium">{t("share.title")}</legend>
          <p className="text-muted-foreground text-xs">{t("share.help")}</p>
          <label className="flex items-center gap-2 text-sm">
            <span className="grow">{t("share.thisBuilding")}</span>
            <input
              name={`percent:${buildingId}`}
              inputMode="decimal"
              aria-label={t("share.percentOf", { name: t("share.thisBuilding") })}
              className={`${INPUT} w-24`}
            />
            <span>%</span>
          </label>
          {others.map((other) => (
            <div key={other.id} className="flex items-center gap-2 text-sm">
              <label className="flex grow items-center gap-2">
                <input name="buildingId" type="checkbox" value={other.id} />
                {other.name}
              </label>
              <input
                name={`percent:${other.id}`}
                inputMode="decimal"
                aria-label={t("share.percentOf", { name: other.name })}
                className={`${INPUT} w-24`}
              />
              <span>%</span>
            </div>
          ))}
        </fieldset>
      ) : null}
      <Result state={state} />
      <div>
        <Button type="submit" disabled={pending}>
          {t("add.button")}
        </Button>
      </div>
    </form>
  );
}

/** Ends a contract on a date, with an optional note. */
export function EndContractForm({ contractId }: { contractId: string }) {
  const t = useTranslations("contracts");
  const [state, action, pending] = useActionState(endContractAction.bind(null, contractId), undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2" aria-label={t("end.title")}>
      <label className="grid gap-1 text-xs">
        {t("end.date")}
        <input name="endedOn" type="date" required className={INPUT} />
      </label>
      <label className="grid gap-1 text-xs">
        {t("end.note")}
        <input name="note" maxLength={500} className={INPUT} />
      </label>
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {t("end.button")}
      </Button>
      <Result state={state} />
    </form>
  );
}

/** A contractor with just a name, so the first contract does not wait on a long form. */
export function AddContractorForm() {
  const t = useTranslations("contracts");
  const [state, action, pending] = useActionState(addContractorAction, undefined);
  return (
    <form action={action} className="grid gap-3 border-t pt-4" aria-label={t("contractor.title")}>
      <h3 className="text-sm font-medium">{t("contractor.title")}</h3>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="grid gap-1 text-sm">
          {t("contractor.name")}
          <input name="name" required maxLength={120} className={INPUT} />
        </label>
        <label className="grid gap-1 text-sm">
          {t("contractor.phone")}
          <input name="phone" type="tel" className={INPUT} />
        </label>
        <label className="grid gap-1 text-sm">
          {t("contractor.email")}
          <input name="email" type="email" className={INPUT} />
        </label>
      </div>
      <Result state={state} />
      <div>
        <Button type="submit" disabled={pending}>
          {t("contractor.button")}
        </Button>
      </div>
    </form>
  );
}
