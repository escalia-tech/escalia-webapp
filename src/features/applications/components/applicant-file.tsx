"use client";

import { useId, useState, useTransition } from "react";

import { Paperclip, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

import {
  ADDRESS_MAX,
  type ApplicantFile,
  type ApplicationDraft,
  type ApplicationOutcome,
  applicationProblem,
  CONTACT_MAX,
  type ConsentPurpose,
  type ConsentText,
  consentOf,
  DOCUMENT_KINDS,
  DOCUMENT_TYPES,
  editable,
  MAX_CO_APPLICANTS,
  MAX_DOCUMENTS,
  MESSAGE_MAX,
  missing,
  NAME_MAX,
  PET_MAX,
  PHONE_MAX,
  PROOF_KINDS,
  type ProofKind,
  refusalMessage,
} from "../schemas/applications.schema";
import {
  addDocumentAction,
  grantConsentAction,
  removeDocumentAction,
  saveApplicationAction,
  submitApplicationAction,
  withdrawApplicationAction,
  withdrawConsentAction,
} from "../server/applications.actions";
import { RecordShareCard } from "./record-share";

const STEPS = ["you", "project", "proof", "consents"] as const;
type Step = (typeof STEPS)[number];
type FileOutcome = ApplicationOutcome & { file?: ApplicantFile };

function Problem({ outcome }: { outcome: ApplicationOutcome | undefined }) {
  const t = useTranslations("applications.problems");
  const key = outcome ? applicationProblem(outcome) : undefined;
  if (!key || !outcome) return null;
  return (
    <Callout tone="danger" role="alert">
      {refusalMessage(outcome) ?? t(key as never)}
    </Callout>
  );
}

function Status({ file }: { file: ApplicantFile }) {
  const t = useTranslations("applications.file.status");
  const reasons = useTranslations("applications.reasons");
  const format = useFormatter();
  const day = (value: string) => format.dateTime(new Date(value), { dateStyle: "long" });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {t("title")}
          <Badge variant={file.state === "DECLINED" || file.state === "WITHDRAWN" ? "secondary" : "default"}>
            {t(`states.${file.state}`)}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {file.submittedAt ? <p>{t("sentOn", { date: day(file.submittedAt) })}</p> : null}
        {file.decidedAt ? <p>{t("decidedOn", { date: day(file.decidedAt) })}</p> : null}
        {file.declineReason ? <p>{t("reason", { reason: reasons(file.declineReason) })}</p> : null}
        {file.waitlistRequested && !file.waitlistKeptUntil ? <Callout>{t("waitlistAsk")}</Callout> : null}
        {file.waitlistKeptUntil ? <p>{t("waitlistUntil", { date: day(file.waitlistKeptUntil) })}</p> : null}
      </CardContent>
    </Card>
  );
}

function YouStep({
  file,
  draft,
  set,
}: {
  file: ApplicantFile;
  draft: ApplicationDraft;
  set: (d: ApplicationDraft) => void;
}) {
  const t = useTranslations("applications.file.you");
  const start = useTranslations("applications.start");
  const id = useId();
  const people = draft.coApplicants;
  const change = (index: number, field: "name" | "email" | "phone" | "language", value: string) =>
    set({ ...draft, coApplicants: people.map((one, i) => (i === index ? { ...one, [field]: value } : one)) });
  return (
    <div className="grid gap-4">
      <dl className="grid gap-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">{t("name")}</dt>
          <dd>{file.applicant.name}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t("email")}</dt>
          <dd>{file.applicant.email}</dd>
        </div>
      </dl>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1 text-sm">
          <label htmlFor={`${id}-phone`}>{t("phone")}</label>
          <Input
            id={`${id}-phone`}
            type="tel"
            autoComplete="tel"
            maxLength={PHONE_MAX}
            value={draft.phone ?? ""}
            onChange={(event) => set({ ...draft, phone: event.target.value })}
          />
        </div>
        <div className="grid gap-1 text-sm">
          <label htmlFor={`${id}-language`}>{t("language")}</label>
          <NativeSelect
            id={`${id}-language`}
            className="w-full"
            value={draft.language ?? file.applicant.language}
            onChange={(event) => set({ ...draft, language: event.target.value as "fr" | "en" })}
          >
            <option value="fr">{start("french")}</option>
            <option value="en">{start("english")}</option>
          </NativeSelect>
        </div>
      </div>
      <fieldset className="grid gap-3">
        <legend className="text-sm font-medium">{t("together")}</legend>
        <p className="text-muted-foreground text-xs">{t("togetherHint")}</p>
        {people.map((person, index) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: the rows have no id until saved
            key={index}
            className="grid gap-2 rounded-md border p-3 sm:grid-cols-[2fr_2fr_1fr_1fr_auto] sm:items-end"
          >
            <div className="grid gap-1 text-sm">
              <label htmlFor={`${id}-co-${index}-name`}>{t("coName")}</label>
              <Input
                id={`${id}-co-${index}-name`}
                maxLength={NAME_MAX}
                value={person.name}
                onChange={(event) => change(index, "name", event.target.value)}
              />
            </div>
            <div className="grid gap-1 text-sm">
              <label htmlFor={`${id}-co-${index}-email`}>{t("coEmail")}</label>
              <Input
                id={`${id}-co-${index}-email`}
                type="email"
                value={person.email ?? ""}
                onChange={(event) => change(index, "email", event.target.value)}
              />
            </div>
            <div className="grid gap-1 text-sm">
              <label htmlFor={`${id}-co-${index}-phone`}>{t("coPhone")}</label>
              <Input
                id={`${id}-co-${index}-phone`}
                type="tel"
                maxLength={PHONE_MAX}
                value={person.phone ?? ""}
                onChange={(event) => change(index, "phone", event.target.value)}
              />
            </div>
            <NativeSelect
              aria-label={t("language")}
              value={person.language}
              onChange={(event) => change(index, "language", event.target.value)}
            >
              <option value="fr">{start("french")}</option>
              <option value="en">{start("english")}</option>
            </NativeSelect>
            <Button
              type="button"
              variant="ghost"
              onClick={() => set({ ...draft, coApplicants: people.filter((_, i) => i !== index) })}
            >
              {t("remove")}
            </Button>
          </div>
        ))}
        {people.length < MAX_CO_APPLICANTS ? (
          <div>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                set({
                  ...draft,
                  coApplicants: [...people, { name: "", email: null, phone: null, language: file.applicant.language }],
                })
              }
            >
              {t("add")}
            </Button>
          </div>
        ) : null}
      </fieldset>
    </div>
  );
}

function YesNo({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean | null | undefined;
  onChange: (v: boolean) => void;
}) {
  const t = useTranslations("applications.file.project");
  const name = useId();
  return (
    <fieldset className="grid gap-1 text-sm">
      <legend>{label}</legend>
      <div className="flex gap-4">
        {[true, false].map((option) => (
          <label key={String(option)} className="flex items-center gap-2">
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
            {option ? t("yes") : t("no")}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ProjectStep({ draft, set }: { draft: ApplicationDraft; set: (d: ApplicationDraft) => void }) {
  const t = useTranslations("applications.file.project");
  const id = useId();
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1 text-sm">
          <label htmlFor={`${id}-move`}>{t("moveIn")}</label>
          <Input
            id={`${id}-move`}
            type="date"
            required
            value={draft.moveInDate ?? ""}
            onChange={(event) => set({ ...draft, moveInDate: event.target.value })}
          />
        </div>
        <div className="grid gap-1 text-sm">
          <label htmlFor={`${id}-adults`}>{t("adults")}</label>
          <Input
            id={`${id}-adults`}
            type="number"
            min={1}
            max={10}
            required
            value={draft.adultsCount ?? ""}
            onChange={(event) =>
              set({ ...draft, adultsCount: event.target.value === "" ? null : Number(event.target.value) })
            }
          />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <YesNo label={t("pets")} value={draft.pets} onChange={(pets) => set({ ...draft, pets })} />
        <YesNo label={t("smoker")} value={draft.smoker} onChange={(smoker) => set({ ...draft, smoker })} />
      </div>
      {draft.pets ? (
        <div className="grid gap-1 text-sm">
          <label htmlFor={`${id}-pet`}>{t("petType")}</label>
          <Input
            id={`${id}-pet`}
            maxLength={PET_MAX}
            value={draft.petType ?? ""}
            onChange={(event) => set({ ...draft, petType: event.target.value })}
          />
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <div className="grid gap-1 text-sm">
          <label htmlFor={`${id}-address`}>{t("address")}</label>
          <Input
            id={`${id}-address`}
            autoComplete="street-address"
            maxLength={ADDRESS_MAX}
            value={draft.currentAddress ?? ""}
            onChange={(event) => set({ ...draft, currentAddress: event.target.value })}
          />
        </div>
        <div className="grid gap-1 text-sm">
          <label htmlFor={`${id}-since`}>{t("since")}</label>
          <Input
            id={`${id}-since`}
            type="date"
            value={draft.currentSince ?? ""}
            onChange={(event) => set({ ...draft, currentSince: event.target.value })}
          />
        </div>
      </div>
      <div className="grid gap-1 text-sm">
        <label htmlFor={`${id}-message`}>{t("message")}</label>
        <Textarea
          id={`${id}-message`}
          rows={4}
          maxLength={MESSAGE_MAX}
          value={draft.message ?? ""}
          onChange={(event) => set({ ...draft, message: event.target.value })}
        />
        <span className="text-muted-foreground text-xs">
          {t("messageHint", { count: (draft.message ?? "").length })}
        </span>
      </div>
    </div>
  );
}

function ContactFields({
  prefix,
  value,
  onChange,
}: {
  prefix: "reference" | "guarantor";
  value: ApplicationDraft["reference"];
  onChange: (value: { name: string; contact: string }) => void;
}) {
  const t = useTranslations("applications.file.proof");
  const id = useId();
  const current = value ?? { name: "", contact: "" };
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="grid gap-1 text-sm">
        <label htmlFor={`${id}-name`}>{t(`${prefix}Name`)}</label>
        <Input
          id={`${id}-name`}
          maxLength={NAME_MAX}
          value={current.name}
          onChange={(event) => onChange({ ...current, name: event.target.value })}
        />
      </div>
      <div className="grid gap-1 text-sm">
        <label htmlFor={`${id}-contact`}>{t(`${prefix}Contact`)}</label>
        <Input
          id={`${id}-contact`}
          maxLength={CONTACT_MAX}
          value={current.contact}
          onChange={(event) => onChange({ ...current, contact: event.target.value })}
        />
      </div>
    </div>
  );
}

function ProofStep({
  file,
  draft,
  set,
  onFile,
  account,
}: {
  file: ApplicantFile;
  draft: ApplicationDraft;
  set: (d: ApplicationDraft) => void;
  onFile: (outcome: FileOutcome) => void;
  account: Account;
}) {
  const t = useTranslations("applications.file.proof");
  const id = useId();
  const [pending, start] = useTransition();
  const toggle = (kind: ProofKind, on: boolean) =>
    set({ ...draft, proofKinds: on ? [...draft.proofKinds, kind] : draft.proofKinds.filter((one) => one !== kind) });
  const full = file.documents.length >= MAX_DOCUMENTS;
  return (
    <div className="grid gap-4">
      <p className="text-sm">{t("intro")}</p>
      {PROOF_KINDS.map((kind) => {
        const chosen = draft.proofKinds.includes(kind);
        const documents = file.documents.filter((one) => one.proofKind === kind);
        return (
          <div key={kind} className="grid gap-2 rounded-md border p-3">
            <div className="flex items-start gap-3 text-sm">
              <Checkbox
                id={`${id}-${kind}`}
                checked={chosen}
                onCheckedChange={(value) => toggle(kind, value === true)}
                className="mt-0.5"
              />
              <label htmlFor={`${id}-${kind}`} className="grid gap-0.5">
                <span className="font-medium">{t(`kinds.${kind}`)}</span>
                <span className="text-muted-foreground text-xs">{t(`hints.${kind}`)}</span>
              </label>
            </div>
            {chosen && kind === "RENT_PAYMENT" ? (
              <RecordShareCard
                file={file}
                signedIn={account.signedIn}
                loginHref={account.loginHref}
                canAttach
                onFile={onFile}
              />
            ) : null}
            {chosen && kind === "LANDLORD_REFERENCE" ? (
              <ContactFields
                prefix="reference"
                value={draft.reference}
                onChange={(reference) => set({ ...draft, reference })}
              />
            ) : null}
            {chosen && kind === "GUARANTOR" ? (
              <ContactFields
                prefix="guarantor"
                value={draft.guarantor}
                onChange={(guarantor) => set({ ...draft, guarantor })}
              />
            ) : null}
            {chosen && (DOCUMENT_KINDS as readonly ProofKind[]).includes(kind) ? (
              <div className="grid gap-2 text-sm">
                <span className="text-muted-foreground text-xs">{t("filesHint")}</span>
                {documents.length === 0 ? <p className="text-muted-foreground text-xs">{t("none")}</p> : null}
                <ul className="grid gap-1">
                  {documents.map((document) => (
                    <li key={document.id} className="flex items-center gap-2">
                      <Paperclip aria-hidden className="size-4" />
                      <span className="truncate">{document.fileName}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={pending}
                        aria-label={t("removeFile", { name: document.fileName })}
                        onClick={() => start(async () => onFile(await removeDocumentAction(file.id, document.id)))}
                      >
                        <Trash2 aria-hidden className="size-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
                {full ? null : (
                  <label className="w-fit">
                    <span className="sr-only">{t("upload")}</span>
                    <input
                      type="file"
                      accept={DOCUMENT_TYPES.join(",")}
                      disabled={pending}
                      className="file:bg-background text-sm file:mr-3 file:rounded-md file:border file:px-3 file:py-1"
                      onChange={(event) => {
                        const picked = event.target.files?.[0];
                        event.target.value = "";
                        if (!picked) return;
                        const data = new FormData();
                        data.set("file", picked, picked.name);
                        data.set("proofKind", kind);
                        start(async () => {
                          // A file is attached to a proof the core already knows: the choice is saved first.
                          const saved = await saveApplicationAction(file.id, draft);
                          if (saved.status !== "done") {
                            onFile(saved);
                            return;
                          }
                          onFile(await addDocumentAction(file.id, data));
                        });
                      }}
                    />
                  </label>
                )}
                {pending ? <span role="status">{t("uploading")}</span> : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function ConsentCard({
  file,
  purpose,
  text,
  onFile,
}: {
  file: ApplicantFile;
  purpose: ConsentPurpose;
  text: ConsentText | undefined;
  onFile: (outcome: FileOutcome) => void;
}) {
  const t = useTranslations("applications.file.consents");
  const format = useFormatter();
  const id = useId();
  const [read, setRead] = useState(false);
  const [pending, start] = useTransition();
  const state = consentOf(file.consents, purpose);
  const granted = state?.granted === true;
  const day = (value: string) => format.dateTime(new Date(value), { dateStyle: "long" });
  const shown = granted ? (state?.acceptedText ?? text) : text;
  return (
    <div className="grid gap-2 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{t(`purposes.${purpose}`)}</span>
        {state?.grantedAt && granted ? <Badge>{t("granted", { date: day(state.grantedAt) })}</Badge> : null}
        {state?.withdrawnAt && !granted ? (
          <Badge variant="secondary">{t("withdrawn", { date: day(state.withdrawnAt) })}</Badge>
        ) : null}
      </div>
      {shown ? (
        <blockquote className="text-muted-foreground border-l-2 pl-3 whitespace-pre-line">
          {shown.text}
          <span className="mt-1 block text-xs">{t("version", { version: shown.version })}</span>
        </blockquote>
      ) : null}
      {granted ? (
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => start(async () => onFile(await withdrawConsentAction(file.id, purpose)))}
          >
            {t("withdraw")}
          </Button>
        </div>
      ) : null}
      {!granted && text ? (
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Checkbox id={`${id}-agree`} checked={read} onCheckedChange={(value) => setRead(value === true)} />
            <label htmlFor={`${id}-agree`}>{t("agree")}</label>
          </div>
          <Button
            type="button"
            disabled={!read || pending}
            onClick={() => start(async () => onFile(await grantConsentAction(file.id, purpose, text.id)))}
          >
            {t("grant")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function ConsentsStep({
  file,
  onFile,
  account,
}: {
  file: ApplicantFile;
  onFile: (outcome: FileOutcome) => void;
  account: Account;
}) {
  const t = useTranslations("applications.file.consents");
  // FR-TEN-05 BR-6: the history is shared only through its own card, signed in, never with a plain checkbox.
  const purposes = [
    ...new Set([...file.consentTexts.map((one) => one.purpose), ...file.consents.map((one) => one.purpose)]),
  ].filter((purpose) => purpose !== "ESCALIA_HISTORY_SHARE");
  return (
    <div className="grid gap-3">
      <p className="text-sm">{t("intro")}</p>
      {purposes.length === 0 ? <p className="text-muted-foreground text-sm">{t("none")}</p> : null}
      {purposes.map((purpose) => (
        <ConsentCard
          key={purpose}
          file={file}
          purpose={purpose}
          text={file.consentTexts.find((one) => one.purpose === purpose)}
          onFile={onFile}
        />
      ))}
      {file.rentalRecordShare ? (
        <RecordShareCard
          file={file}
          signedIn={account.signedIn}
          loginHref={account.loginHref}
          canAttach={false}
          onFile={onFile}
        />
      ) : null}
    </div>
  );
}

/** Whether this browser is signed in to an Escalia account, and where to sign in and come back (FR-TEN-05 BR-6). */
export type Account = { signedIn: boolean; loginHref: `/${string}` };

/** "Mon dossier" (FR-APP-02 section 6, FR-APP-03): the four steps, the consents, the state, and withdrawal. */
export function ApplicantFileView({ initial, account }: { initial: ApplicantFile; account: Account }) {
  const t = useTranslations("applications.file");
  const whatMissing = useTranslations("applications.missing");
  const [file, setFile] = useState(initial);
  const [draft, setDraft] = useState<ApplicationDraft>(initial.draft);
  const [step, setStep] = useState<Step>("you");
  const [outcome, setOutcome] = useState<ApplicationOutcome | undefined>(undefined);
  const [saved, setSaved] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [pending, start] = useTransition();
  const canEdit = editable(file.state);
  const index = STEPS.indexOf(step);

  const apply = (result: FileOutcome) => {
    setOutcome(result);
    if (result.file) {
      setFile(result.file);
      setDraft(result.file.draft);
    }
  };
  const save = (then?: () => void) =>
    start(async () => {
      setSaved(false);
      const result = await saveApplicationAction(file.id, draft);
      apply(result);
      if (result.status === "done") {
        setSaved(true);
        then?.();
      }
    });
  const gap = missing({ draft: file.draft, documents: file.documents, rentalRecordShare: file.rentalRecordShare });

  return (
    <div className="grid gap-4">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("for", { listing: file.listingTitle })}</p>
      </header>
      {file.state !== "DRAFT" ? <Status file={file} /> : null}
      <Problem outcome={outcome} />
      {canEdit ? (
        <Card>
          <CardHeader>
            <CardDescription>{t("stepOf", { current: index + 1, total: STEPS.length })}</CardDescription>
            <CardTitle>{t(`steps.${step}`)}</CardTitle>
            <nav aria-label={t("title")}>
              <ol className="mt-2 flex flex-wrap gap-2 text-xs">
                {STEPS.map((one, position) => (
                  <li key={one}>
                    <button
                      type="button"
                      aria-current={one === step ? "step" : undefined}
                      className={`rounded-full border px-3 py-1 ${one === step ? "bg-primary text-primary-foreground" : ""}`}
                      onClick={() => setStep(one)}
                    >
                      {position + 1}. {t(`steps.${one}`)}
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          </CardHeader>
          <CardContent className="grid gap-4">
            {step === "you" ? <YouStep file={file} draft={draft} set={setDraft} /> : null}
            {step === "project" ? <ProjectStep draft={draft} set={setDraft} /> : null}
            {step === "proof" ? (
              <ProofStep file={file} draft={draft} set={setDraft} onFile={apply} account={account} />
            ) : null}
            {step === "consents" ? <ConsentsStep file={file} onFile={apply} account={account} /> : null}
            {saved ? (
              <p role="status" className="text-muted-foreground text-xs">
                {t("saved")}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={index === 0}
                onClick={() => setStep(STEPS[Math.max(0, index - 1)])}
              >
                {t("back")}
              </Button>
              {step === "consents" ? null : (
                <Button type="button" disabled={pending} onClick={() => save(() => setStep(STEPS[index + 1]))}>
                  {pending ? t("saving") : t("next")}
                </Button>
              )}
            </div>
            {step === "consents" && file.state === "DRAFT" ? (
              <div className="grid gap-2 border-t pt-4">
                {gap ? <Callout tone="warning">{t("missing", { what: whatMissing(gap as never) })}</Callout> : null}
                <p className="text-muted-foreground text-xs">{t("submitHint")}</p>
                <div>
                  <Button
                    type="button"
                    disabled={pending || gap !== undefined}
                    onClick={() => start(async () => apply(await submitApplicationAction(file.id)))}
                  >
                    {t("submit")}
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t("steps.consents")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ConsentsStep file={file} onFile={apply} account={account} />
          </CardContent>
        </Card>
      )}
      <p className="text-muted-foreground text-xs">{t("retention", { days: file.retentionDays })}</p>
      {file.state !== "WITHDRAWN" ? (
        <div>
          <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmWithdraw(true)}>
            {t("withdraw")}
          </Button>
        </div>
      ) : null}
      <AlertDialog open={confirmWithdraw} onOpenChange={setConfirmWithdraw}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("withdrawTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("withdrawDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("keep")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() => start(async () => apply(await withdrawApplicationAction(file.id)))}
            >
              {t("withdrawConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
