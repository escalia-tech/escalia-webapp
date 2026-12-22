"use client";

import { useActionState, useEffect, useState } from "react";

import { useTranslations } from "next-intl";

import { SuccessToast } from "@/components/feedback/success-toast";
import { CONTROL } from "@/components/forms/control";
import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { useKeptForm } from "@/components/forms/kept-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import {
  BILLINGS,
  CATEGORIES,
  type ContractInlineField,
  type Contractor,
  contractFieldProblem,
  type InvalidReason,
  RENEWALS,
  type ServiceContract,
} from "../schemas/contracts.schema";
import {
  addContractAction,
  addContractorAction,
  type ContractFormState,
  endContractAction,
  updateContractAction,
} from "../server/contracts.actions";
import { ContractorCombobox } from "./contractor-combobox";

function Result({ state }: { state: ContractFormState }) {
  const t = useTranslations("contracts");
  const reason = state?.status === "invalid" ? state.reason : undefined;
  const shownInline = reason
    ? (
        [
          "category",
          "contractor",
          "label",
          "startsOn",
          "endsOn",
          "amount",
          "renewalKind",
          "billingPeriod",
          "endedOn",
          "name",
        ] as const
      ).some((field) => contractFieldProblem(reason, field) !== undefined)
    : false;
  return (
    <div aria-live="polite">
      {state?.status === "saved" ? <SuccessToast message={t("saved")} of={state} /> : null}
      {state?.status === "invalid" && !shownInline ? (
        <FormAlert of={state}>{t(`invalid.${state.reason}`)}</FormAlert>
      ) : null}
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
function ContractFields({
  contractors,
  contract,
  invalidReason,
}: {
  contractors: Contractor[];
  contract?: ServiceContract;
  invalidReason?: InvalidReason;
}) {
  const t = useTranslations("contracts");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>(contract?.category ?? "INSURANCE");
  const errorFor = (field: ContractInlineField) => {
    const problem = contractFieldProblem(invalidReason, field);
    return problem ? t(`invalid.${problem}` as never) : undefined;
  };
  const contractorRequired = category !== "INSURANCE";
  const labelRequired = category === "OTHER";
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <FormField label={t("fields.category")} error={errorFor("category")}>
        <select
          name="category"
          required
          className={CONTROL}
          value={category}
          onChange={(event) => setCategory(event.target.value as (typeof CATEGORIES)[number])}
        >
          {CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {t(`category.${value}`)}
            </option>
          ))}
        </select>
      </FormField>
      <FormField
        label={t("fields.contractor")}
        optional={!contractorRequired}
        hint={category === "INSURANCE" ? t("fields.insuranceHint") : undefined}
        error={errorFor("contractor")}
      >
        <ContractorCombobox
          key={contract?.id ?? "new-contract"}
          name="contractorId"
          contractors={contractors}
          initialValue={contract?.contractorId ?? ""}
          savedName={contract?.contractorName}
          required={contractorRequired}
        />
      </FormField>
      <FormField label={t("fields.label")} optional={!labelRequired} error={errorFor("label")}>
        <Input name="label" maxLength={120} defaultValue={contract?.label ?? ""} />
      </FormField>
      <FormField label={t("fields.requiredBy")} error={errorFor("requiredByText")} optional>
        <Input name="requiredByText" maxLength={160} defaultValue={contract?.requiredByText ?? ""} />
      </FormField>
      <FormField label={t("fields.amount")} error={errorFor("amount")}>
        <Input name="amount" inputMode="decimal" required defaultValue={dollars(contract?.amountCents)} />
      </FormField>
      <FormField label={t("fields.billingPeriod")} error={errorFor("billingPeriod")}>
        <select name="billingPeriod" required className={CONTROL} defaultValue={contract?.billingPeriod ?? "MONTHLY"}>
          {BILLINGS.map((value) => (
            <option key={value} value={value}>
              {t(`billing.${value}`)}
            </option>
          ))}
        </select>
      </FormField>
      <label className="flex items-center gap-2 pt-6 text-sm">
        <input name="taxesIncluded" type="checkbox" defaultChecked={contract?.taxesIncluded === true} />
        {t("fields.taxesIncluded")}
      </label>
      <FormField label={t("fields.startsOn")} error={errorFor("startsOn")}>
        <Input name="startsOn" type="date" required defaultValue={contract?.startsOn} />
      </FormField>
      <FormField label={t("fields.endsOn")} error={errorFor("endsOn")} optional>
        <Input name="endsOn" type="date" defaultValue={contract?.endsOn ?? ""} />
      </FormField>
      <FormField label={t("fields.renewalKind")} error={errorFor("renewalKind")}>
        <select name="renewalKind" required className={CONTROL} defaultValue={contract?.renewalKind ?? "NONE"}>
          {RENEWALS.map((value) => (
            <option key={value} value={value}>
              {t(`renewal.${value}`)}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label={t("fields.renewalMonths")} optional>
        <Input name="renewalMonths" type="number" min={1} defaultValue={contract?.renewalMonths ?? ""} />
      </FormField>
      <FormField label={t("fields.noticeDays")} optional>
        <Input name="noticeDays" type="number" min={1} defaultValue={contract?.noticeDays ?? ""} />
      </FormField>
    </div>
  );
}

/** The new-contract form; the contract covers this building, and the others the landlord ticks (BR-11). */
export function AddContractForm({
  buildingId,
  contractors,
  others,
  onCancel,
  onSaved,
}: {
  buildingId: string;
  contractors: Contractor[];
  others: { id: string; name: string }[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("contracts");
  const [state, action, pending] = useActionState(addContractAction.bind(null, buildingId), undefined);
  const kept = useKeptForm(action, state, (value) => value?.status === "saved");
  useEffect(() => {
    if (state?.status === "saved") onSaved();
  }, [onSaved, state]);
  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-3 border-t pt-4" aria-label={t("add.title")}>
      <h3 className="text-sm font-medium">{t("add.title")}</h3>
      <ContractFields
        contractors={contractors}
        invalidReason={state?.status === "invalid" ? state.reason : undefined}
      />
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
      <div className="flex flex-wrap gap-2">
        <Button type="submit" pending={pending}>
          {t("add.button")}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          {t("cancel")}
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
  onCancel,
  onSaved,
}: {
  contract: ServiceContract;
  contractors: Contractor[];
  buildings: { id: string; name: string }[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("contracts");
  const [state, action, pending] = useActionState(updateContractAction.bind(null, contract.id), undefined);
  const kept = useKeptForm(action, state);
  useEffect(() => {
    if (state?.status === "saved") onSaved();
  }, [onSaved, state]);
  const shares = new Map(contract.buildings.map((share) => [share.buildingId, share.shareBp]));
  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-3 pt-3" aria-label={t("edit.title")}>
      <ContractFields
        contractors={contractors}
        contract={contract}
        invalidReason={state?.status === "invalid" ? state.reason : undefined}
      />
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
      <div className="flex flex-wrap gap-2">
        <Button type="submit" pending={pending}>
          {t("edit.button")}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}

/** Ends a contract on a date, with an optional note. */
export function EndContractForm({
  contractId,
  onCancel,
  onSaved,
}: {
  contractId: string;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("contracts");
  const [state, action, pending] = useActionState(endContractAction.bind(null, contractId), undefined);
  const kept = useKeptForm(action, state);
  useEffect(() => {
    if (state?.status === "saved") onSaved();
  }, [onSaved, state]);
  return (
    <form
      ref={kept.ref}
      onSubmit={kept.onSubmit}
      className="flex flex-wrap items-end gap-2"
      aria-label={t("end.title")}
    >
      <FormField
        label={t("end.date")}
        error={state?.status === "invalid" && state.reason === "endedOn" ? t("invalid.endedOn") : undefined}
      >
        <Input name="endedOn" type="date" required />
      </FormField>
      <FormField label={t("end.note")} optional>
        <Input name="note" maxLength={500} />
      </FormField>
      <div className="flex gap-2">
        <Button type="submit" variant="outline" size="sm" pending={pending}>
          {t("end.button")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={pending}>
          {t("cancel")}
        </Button>
      </div>
      <Result state={state} />
    </form>
  );
}

/** A contractor with just a name, so the first contract does not wait on a long form. */
export function AddContractorForm({ onCancel, onSaved }: { onCancel: () => void; onSaved: () => void }) {
  const t = useTranslations("contracts");
  const [state, action, pending] = useActionState(addContractorAction, undefined);
  const kept = useKeptForm(action, state, (value) => value?.status === "saved");
  useEffect(() => {
    if (state?.status === "saved") onSaved();
  }, [onSaved, state]);
  return (
    <form
      ref={kept.ref}
      onSubmit={kept.onSubmit}
      className="grid gap-3 border-t pt-4"
      aria-label={t("contractor.title")}
    >
      <h3 className="text-sm font-medium">{t("contractor.title")}</h3>
      <div className="grid gap-3 md:grid-cols-3">
        <FormField
          label={t("contractor.name")}
          error={state?.status === "invalid" && state.reason === "name" ? t("invalid.name") : undefined}
        >
          <Input name="name" required maxLength={120} />
        </FormField>
        <FormField label={t("contractor.phone")} optional>
          <Input name="phone" type="tel" autoComplete="tel" />
        </FormField>
        <FormField label={t("contractor.email")} optional>
          <Input name="email" type="email" autoComplete="email" />
        </FormField>
      </div>
      <Result state={state} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" pending={pending}>
          {t("contractor.button")}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
