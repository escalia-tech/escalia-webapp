"use client";

import { useActionState } from "react";

import { useTranslations } from "next-intl";

import { SuccessToast } from "@/components/feedback/success-toast";
import { CONTROL } from "@/components/forms/control";
import { FormAlert } from "@/components/forms/form-alert";
import { useKeptForm } from "@/components/forms/kept-form";
import { Button } from "@/components/ui/button";

import { BILLINGS, CATEGORIES, type Contractor, RENEWALS, type ServiceContract } from "../schemas/contracts.schema";
import {
  addContractAction,
  addContractorAction,
  type ContractFormState,
  endContractAction,
  updateContractAction,
} from "../server/contracts.actions";

function Result({ state }: { state: ContractFormState }) {
  const t = useTranslations("contracts");
  return (
    <div aria-live="polite">
      {state?.status === "saved" ? <SuccessToast message={t("saved")} of={state} /> : null}
      {state?.status === "invalid" ? <FormAlert of={state}>{t(`invalid.${state.reason}`)}</FormAlert> : null}
      {state?.status === "refused" ? <FormAlert of={state}>{state.message ?? t("refused")}</FormAlert> : null}
    </div>
  );
}

/** Dollars from cents as a person types them, "1250,50"; empty when there is no amount. */
function dollars(cents: number | null | undefined): string {
  if (cents == null) return "";
  const whole = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest === 0 ? String(whole) : `${whole},${String(rest).padStart(2, "0")}`;
}

/** A share in basis points as a percentage a person types, "33,34". */
function percent(shareBp: number): string {
  return dollars(shareBp);
}

/** The typed fields of a contract, empty for a new one or filled with what the contract says. */
function ContractFields({ contractors, contract }: { contractors: Contractor[]; contract?: ServiceContract }) {
  const t = useTranslations("contracts");
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <label className="grid gap-1 text-sm">
        {t("fields.category")}
        <select name="category" required className={CONTROL} defaultValue={contract?.category}>
          {CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {t(`category.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        {t("fields.contractor")}
        <select name="contractorId" className={CONTROL} defaultValue={contract?.contractorId ?? ""}>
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
        <input name="label" maxLength={120} className={CONTROL} defaultValue={contract?.label ?? ""} />
      </label>
      <label className="grid gap-1 text-sm">
        {t("fields.amount")}
        <input
          name="amount"
          inputMode="decimal"
          required
          className={CONTROL}
          defaultValue={dollars(contract?.amountCents)}
        />
      </label>
      <label className="grid gap-1 text-sm">
        {t("fields.billingPeriod")}
        <select name="billingPeriod" required className={CONTROL} defaultValue={contract?.billingPeriod ?? "MONTHLY"}>
          {BILLINGS.map((value) => (
            <option key={value} value={value}>
              {t(`billing.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 pt-6 text-sm">
        <input name="taxesIncluded" type="checkbox" defaultChecked={contract?.taxesIncluded === true} />
        {t("fields.taxesIncluded")}
      </label>
      <label className="grid gap-1 text-sm">
        {t("fields.startsOn")}
        <input name="startsOn" type="date" required className={CONTROL} defaultValue={contract?.startsOn} />
      </label>
      <label className="grid gap-1 text-sm">
        {t("fields.endsOn")}
        <input name="endsOn" type="date" className={CONTROL} defaultValue={contract?.endsOn ?? ""} />
      </label>
      <label className="grid gap-1 text-sm">
        {t("fields.renewalKind")}
        <select name="renewalKind" required className={CONTROL} defaultValue={contract?.renewalKind ?? "NONE"}>
          {RENEWALS.map((value) => (
            <option key={value} value={value}>
              {t(`renewal.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        {t("fields.renewalMonths")}
        <input
          name="renewalMonths"
          type="number"
          min={1}
          className={CONTROL}
          defaultValue={contract?.renewalMonths ?? ""}
        />
      </label>
      <label className="grid gap-1 text-sm">
        {t("fields.noticeDays")}
        <input name="noticeDays" type="number" min={1} className={CONTROL} defaultValue={contract?.noticeDays ?? ""} />
      </label>
    </div>
  );
}

/** The new-contract form; the contract covers this building, and the others the landlord ticks (BR-11). */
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
  const kept = useKeptForm(action, state, (value) => value?.status === "saved");
  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-3 border-t pt-4" aria-label={t("add.title")}>
      <h3 className="text-sm font-medium">{t("add.title")}</h3>
      <ContractFields contractors={contractors} />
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
              className={`${CONTROL} w-24`}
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
                className={`${CONTROL} w-24`}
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

/**
 * Edits the one contract, from any building it covers (BR-11): its fields, and which buildings it covers with their
 * shares. A building left unticked keeps its past share as history (AC-N3); the shares kept must total 100 %.
 */
export function EditContractForm({
  contract,
  contractors,
  buildings,
}: {
  contract: ServiceContract;
  contractors: Contractor[];
  buildings: { id: string; name: string }[];
}) {
  const t = useTranslations("contracts");
  const [state, action, pending] = useActionState(updateContractAction.bind(null, contract.id), undefined);
  const kept = useKeptForm(action, state);
  const shares = new Map(contract.buildings.map((share) => [share.buildingId, share.shareBp]));
  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-3 pt-3" aria-label={t("edit.title")}>
      <ContractFields contractors={contractors} contract={contract} />
      <fieldset className="grid gap-2 rounded-md border p-3">
        <legend className="px-1 text-sm font-medium">{t("edit.buildings")}</legend>
        <p className="text-muted-foreground text-xs">{t("edit.help")}</p>
        {buildings.map((building) => {
          const share = shares.get(building.id);
          return (
            <div key={building.id} className="flex items-center gap-2 text-sm">
              <label className="flex grow items-center gap-2">
                <input name="buildingId" type="checkbox" value={building.id} defaultChecked={share !== undefined} />
                {building.name}
              </label>
              <input
                name={`percent:${building.id}`}
                inputMode="decimal"
                aria-label={t("share.percentOf", { name: building.name })}
                className={`${CONTROL} w-24`}
                defaultValue={share === undefined ? "" : percent(share)}
              />
              <span>%</span>
            </div>
          );
        })}
      </fieldset>
      <Result state={state} />
      <div>
        <Button type="submit" disabled={pending}>
          {t("edit.button")}
        </Button>
      </div>
    </form>
  );
}

/** Ends a contract on a date, with an optional note. */
export function EndContractForm({ contractId }: { contractId: string }) {
  const t = useTranslations("contracts");
  const [state, action, pending] = useActionState(endContractAction.bind(null, contractId), undefined);
  const kept = useKeptForm(action, state);
  return (
    <form
      ref={kept.ref}
      onSubmit={kept.onSubmit}
      className="flex flex-wrap items-end gap-2"
      aria-label={t("end.title")}
    >
      <label className="grid gap-1 text-xs">
        {t("end.date")}
        <input name="endedOn" type="date" required className={CONTROL} />
      </label>
      <label className="grid gap-1 text-xs">
        {t("end.note")}
        <input name="note" maxLength={500} className={CONTROL} />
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
  const kept = useKeptForm(action, state, (value) => value?.status === "saved");
  return (
    <form
      ref={kept.ref}
      onSubmit={kept.onSubmit}
      className="grid gap-3 border-t pt-4"
      aria-label={t("contractor.title")}
    >
      <h3 className="text-sm font-medium">{t("contractor.title")}</h3>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="grid gap-1 text-sm">
          {t("contractor.name")}
          <input name="name" required maxLength={120} className={CONTROL} />
        </label>
        <label className="grid gap-1 text-sm">
          {t("contractor.phone")}
          <input name="phone" type="tel" className={CONTROL} />
        </label>
        <label className="grid gap-1 text-sm">
          {t("contractor.email")}
          <input name="email" type="email" className={CONTROL} />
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
