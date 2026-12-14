"use client";

import { useActionState, useState, useTransition } from "react";

import { useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { ConfirmAction } from "@/components/feedback/confirm-action";
import { SuccessToast } from "@/components/feedback/success-toast";
import { CONTROL } from "@/components/forms/control";
import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { useKeptForm } from "@/components/forms/kept-form";
import { LegalChip } from "@/components/legal/legal-chip";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/info-tip";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

import {
  CLAUSE_G_KINDS,
  type Lease,
  type LeaseFinding,
  type LeaseTermsField,
  type LeaseTermsInvalidReason,
  leaseTermsFieldError,
  PAYMENT_METHODS,
  TERM_KINDS,
} from "../schemas/leases.schema";
import {
  cancelLeaseAction,
  clauseGProposalAction,
  type LeaseFormState,
  saveTermsAction,
} from "../server/leases.actions";
import { centsText } from "./parties-editor";

const TONES: Partial<Record<string, "danger" | "warning" | "info">> = { BLOCK: "danger", WARN: "warning" };

/** A yes-or-no select: "" when nothing was chosen. */
function yesNo(value: boolean | null | undefined): "" | "yes" | "no" {
  if (value == null) return "";
  return value ? "yes" : "no";
}

const LOCKED = ["OUT_FOR_SIGNATURE", "SIGNED", "ACTIVE", "RECORDED", "ENDED", "CANCELLED"];

function Outcome({ state }: { state: LeaseFormState }) {
  const t = useTranslations("leases");
  if (state === undefined) return null;
  if (state.status === "done") return <SuccessToast message={t("terms.saved")} of={state} />;
  if (state.status === "invalid") return <FormAlert of={state}>{t(`invalid.${state.reason}`)}</FormAlert>;
  return (
    <FormAlert of={state}>{state.reason ? t(`refusals.${state.reason}`) : (state.message ?? t("refused"))}</FormAlert>
  );
}

/** What the rules found in the terms, in the page language. A warning is accepted by ticking its box. */
export function Findings({ findings }: { findings: LeaseFinding[] }) {
  const t = useTranslations("leases");
  const english = useLocale().startsWith("en");
  const pick = (text: { fr: string; en: string }) => (english ? text.en : text.fr);
  if (findings.length === 0) return null;
  return (
    <ul className="grid gap-2" aria-label={t("terms.findings")}>
      {findings.map((finding) => (
        <li key={finding.ruleKey}>
          <Callout tone={TONES[finding.outcome] ?? "info"}>
            {finding.outcome === "WARN" ? (
              <span className="mr-1 rounded-sm border px-1 text-xs font-semibold uppercase">{t("terms.toCheck")}</span>
            ) : null}
            <strong>{pick(finding.title)}</strong> {pick(finding.sentence)}
            {finding.alternative ? <> {pick(finding.alternative)}</> : null}
            {finding.citation ? (
              <>
                {" "}
                <LegalChip
                  citation={finding.citation}
                  title={pick(finding.title)}
                  sentence={pick(finding.sentence)}
                  alternative={finding.alternative ? pick(finding.alternative) : null}
                  ruleKey={finding.ruleKey}
                  audience="LANDLORD"
                />
              </>
            ) : null}
            {finding.outcome === "WARN" ? (
              <label className="mt-2 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="acknowledged"
                  value={finding.ruleKey}
                  defaultChecked={finding.acknowledged === true}
                />
                {t("terms.acknowledge")}
              </label>
            ) : null}
          </Callout>
        </li>
      ))}
    </ul>
  );
}

function ClauseG({ lease, fieldError }: { lease: Lease; fieldError: (field: LeaseTermsField) => string | undefined }) {
  const t = useTranslations("leases");
  const clause = lease.terms?.clauseG;
  const [kind, setKind] = useState<string>(clause?.kind ?? "");
  const [amount, setAmount] = useState(centsText(clause?.amountCents));
  const [start, setStart] = useState(clause?.periodStart ?? "");
  const [end, setEnd] = useState(clause?.periodEnd ?? "");
  const [note, setNote] = useState<string | undefined>();
  const [pending, run] = useTransition();
  const propose = () =>
    run(async () => {
      const proposal = await clauseGProposalAction(lease.id);
      if (proposal.status === "proposal") {
        setKind("LOWEST_RENT");
        setAmount(centsText(proposal.amountCents));
        setStart(proposal.periodStart ?? "");
        setEnd(proposal.periodEnd ?? "");
        setNote(t("terms.clauseG.proposed"));
      } else {
        setNote(t("terms.clauseG.noHistory"));
      }
    });
  return (
    <fieldset className="grid gap-3 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">
        {t("terms.clauseG.title")}
        <InfoTip help="lease.clauseG" term={t("terms.clauseG.title")} />
      </legend>
      <p className="text-muted-foreground text-sm">{t("terms.clauseG.help")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={t("terms.clauseG.kind")} error={fieldError("clauseGKind")}>
          <select name="clauseGKind" value={kind} onChange={(event) => setKind(event.target.value)} className={CONTROL}>
            <option value="">{t("terms.choose")}</option>
            {CLAUSE_G_KINDS.map((one) => (
              <option key={one} value={one}>
                {t(`terms.clauseG.kinds.${one}`)}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label={t("terms.clauseG.amount")} error={fieldError("clauseGAmount")}>
          <input
            name="clauseGAmount"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className={CONTROL}
          />
        </FormField>
        <FormField label={t("terms.clauseG.start")} error={fieldError("clauseGStart")}>
          <input
            type="date"
            name="clauseGStart"
            value={start}
            onChange={(event) => setStart(event.target.value)}
            className={CONTROL}
          />
        </FormField>
        <FormField label={t("terms.clauseG.end")} error={fieldError("clauseGEnd")}>
          <input
            type="date"
            name="clauseGEnd"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
            className={CONTROL}
          />
        </FormField>
        <FormField label={t("terms.clauseG.ref")} error={fieldError("clauseGRef")}>
          <input name="clauseGRef" defaultValue={clause?.talDecisionRef ?? ""} maxLength={60} className={CONTROL} />
        </FormField>
      </div>
      <div className="flex items-center gap-3">
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={propose}>
          {t("terms.clauseG.propose")}
        </Button>
        {note ? <span className="text-muted-foreground text-sm">{note}</span> : null}
      </div>
    </fieldset>
  );
}

function CancelButton({ leaseId }: { leaseId: string }) {
  const t = useTranslations("leases");
  const [pending, run] = useTransition();
  const [failed, setFailed] = useState<string | undefined>();
  return (
    <div className="grid gap-2">
      {failed ? <Callout tone="danger">{failed}</Callout> : null}
      <div>
        <ConfirmAction
          trigger={
            <Button type="button" variant="outline" disabled={pending}>
              {t("terms.cancel")}
            </Button>
          }
          title={t("terms.cancelConfirm.title")}
          description={t("terms.cancelConfirm.description")}
          confirmLabel={t("terms.cancelConfirm.action")}
          destructive
          onConfirm={() =>
            run(async () => {
              const outcome = await cancelLeaseAction(leaseId);
              if (outcome.status === "refused") {
                setFailed(outcome.reason ? t(`refusals.${outcome.reason}`) : (outcome.message ?? t("refused")));
              }
            })
          }
        />
      </div>
    </div>
  );
}

/** The terms of the lease (FR-LEASE-01): the landlord fills, the rules answer with findings, the draft is previewed. */
export function TermsEditor({ lease }: { lease: Lease }) {
  const t = useTranslations("leases");
  const [state, action, pending] = useActionState<LeaseFormState, FormData>(
    saveTermsAction.bind(null, lease.id),
    undefined,
  );
  const kept = useKeptForm(action, state);
  const terms = lease.terms;
  const locked = LOCKED.includes(lease.status);
  const [kind, setKind] = useState<string>(terms?.termKind ?? "FIXED");
  const reason =
    state?.status === "invalid" && ["dates", "rent", "payment", "clauseG", "clauseF"].includes(state.reason)
      ? (state.reason as LeaseTermsInvalidReason)
      : undefined;
  const fieldError = (field: LeaseTermsField) => {
    const category = reason && leaseTermsFieldError(reason, field) ? reason : undefined;
    return category ? t(`invalid.${category}`) : undefined;
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("terms.title")}</CardTitle>
        <CardDescription>{t("terms.description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {lease.paymentReference ? (
          <p className="text-sm">
            {t("terms.reference")}: <code>{lease.paymentReference}</code>
          </p>
        ) : null}
        {locked ? <Callout tone="info">{t("terms.locked")}</Callout> : null}
        <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-4">
          <fieldset disabled={locked} className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <fieldset className="grid gap-1 text-sm">
                <legend className="font-medium">{t("terms.termKind")}</legend>
                <RadioGroup
                  name="termKind"
                  value={kind}
                  onValueChange={setKind}
                  aria-label={t("terms.termKind")}
                  className="grid gap-2 sm:grid-cols-2"
                >
                  {TERM_KINDS.map((one) => (
                    <div key={one} className="flex min-h-11 items-center gap-2 rounded-md border p-3 text-sm">
                      <RadioGroupItem value={one} aria-label={t(`terms.termKinds.${one}`)} />
                      {t(`terms.termKinds.${one}`)}
                    </div>
                  ))}
                </RadioGroup>
              </fieldset>
              <FormField label={t("terms.startDate")} error={fieldError("startDate")}>
                <input
                  type="date"
                  name="startDate"
                  defaultValue={terms?.startDate ?? ""}
                  required
                  className={CONTROL}
                />
              </FormField>
              {kind === "FIXED" ? (
                <FormField label={t("terms.endDate")} error={fieldError("endDate")}>
                  <input type="date" name="endDate" defaultValue={terms?.endDate ?? ""} className={CONTROL} />
                </FormField>
              ) : null}
              <FormField label={t("terms.rent")} error={fieldError("rentAmount")}>
                <input
                  name="rent"
                  inputMode="decimal"
                  defaultValue={centsText(terms?.rentCents)}
                  required
                  className={CONTROL}
                />
              </FormField>
              <FormField label={t("terms.dueDay")} error={fieldError("dueDay")}>
                <input name="dueDay" defaultValue={terms?.dueDay ?? "1"} required className={CONTROL} />
              </FormField>
              <FormField label={t("terms.firstPaymentDate")} error={fieldError("firstPaymentDate")}>
                <input
                  type="date"
                  name="firstPaymentDate"
                  defaultValue={terms?.firstPaymentDate ?? ""}
                  required
                  className={CONTROL}
                />
              </FormField>
              <FormField label={t("terms.firstPayment")} error={fieldError("firstPaymentAmount")}>
                <input
                  name="firstPayment"
                  inputMode="decimal"
                  defaultValue={centsText(terms?.firstPaymentCents)}
                  required
                  className={CONTROL}
                />
              </FormField>
            </div>
            <fieldset className="grid gap-2" aria-invalid={fieldError("paymentMethods") ? true : undefined}>
              <legend className="text-sm font-medium">{t("terms.methods")}</legend>
              {fieldError("paymentMethods") ? (
                <p role="alert" className="text-destructive text-xs font-medium">
                  {fieldError("paymentMethods")}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-4 text-sm">
                {PAYMENT_METHODS.map((method) => (
                  <label key={method} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      name="methods"
                      value={method}
                      defaultChecked={terms ? terms.acceptedPaymentMethods.includes(method) : method === "INTERAC"}
                    />
                    {t(`terms.paymentMethods.${method}`)}
                  </label>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="postdated" defaultChecked={terms?.postdatedChequesRequired === true} />
                {t("terms.postdated")}
              </label>
            </fieldset>
            <ClauseG lease={lease} fieldError={fieldError} />
            <fieldset className="grid gap-3 rounded-md border p-3">
              <legend className="px-1 text-sm font-medium">{t("terms.clauseF.title")}</legend>
              <p className="text-muted-foreground text-sm">{t("terms.clauseF.help")}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label={t("terms.clauseF.applies")} error={fieldError("clauseFApplies")}>
                  <select name="clauseF" defaultValue={yesNo(terms?.clauseF?.applies)} className={CONTROL}>
                    <option value="">{t("terms.choose")}</option>
                    <option value="yes">{t("terms.yes")}</option>
                    <option value="no">{t("terms.no")}</option>
                  </select>
                </FormField>
                <FormField label={t("terms.clauseF.max")} error={fieldError("clauseFMax")}>
                  <input
                    name="clauseFMax"
                    inputMode="decimal"
                    defaultValue={centsText(terms?.clauseF?.maxRentCents)}
                    className={CONTROL}
                  />
                </FormField>
              </div>
            </fieldset>
            <label className="grid gap-1 text-sm">
              {t("terms.otherConditions")}
              <textarea
                name="otherConditions"
                defaultValue={terms?.otherConditions ?? ""}
                maxLength={2000}
                rows={4}
                className="border-input bg-background rounded-md border p-2 text-sm"
              />
            </label>
            <Findings findings={lease.findings ?? []} />
          </fieldset>
          <Outcome state={state} />
          <div className="flex flex-wrap items-center gap-3">
            {locked ? null : (
              <Button type="submit" pending={pending}>
                {t("terms.save")}
              </Button>
            )}
            {terms ? (
              <a
                className="text-sm underline"
                href={`/api/bff/leases/preview?leaseId=${lease.id}`}
                target="_blank"
                rel="noreferrer"
              >
                {t("terms.preview")}
              </a>
            ) : null}
          </div>
        </form>
        {terms && !locked ? <CancelButton leaseId={lease.id} /> : null}
        {terms ? <p className="text-muted-foreground text-xs">{t("terms.previewNote")}</p> : null}
      </CardContent>
    </Card>
  );
}
