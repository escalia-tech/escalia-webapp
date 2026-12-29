"use client";

import { useEffect, useId, useState, useTransition } from "react";

import { FileText, Lock } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "@/i18n/navigation";
import { TIME_ZONE } from "@/lib/format";

import {
  type ApplicationDetail,
  type ApplicationOutcome,
  applicationProblem,
  consentOf,
  DECLINE_REASONS,
  type DecisionKind,
  HOLD_MAX,
  NOTE_MAX,
  refusalMessage,
} from "../schemas/applications.schema";
import {
  addNoteAction,
  decideAction,
  loadApplicationAction,
  prepareLeaseAction,
  releaseHoldAction,
  requestWaitlistAction,
  setHoldAction,
} from "../server/applications.actions";
import { SharedRecordView } from "./shared-record";

type DetailOutcome = ApplicationOutcome & { detail?: ApplicationDetail };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-medium">{title}</h3>
      {children}
    </section>
  );
}

function Locked({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted-foreground flex items-center gap-2 text-xs">
      <Lock aria-hidden className="size-3.5" />
      {children}
    </p>
  );
}

function Reach({ label, value, locked }: { label: string; value: ApplicationDetail["reference"]; locked: string }) {
  if (!value) return <Locked>{locked}</Locked>;
  return (
    <p className="text-sm">
      {label} : {value.name} · {value.contact}
    </p>
  );
}

/** FR-APP-03 BR-4: the files only under PROOF_REVIEW; each opens stamped (section 11). */
function Documents({ detail }: { detail: ApplicationDetail }) {
  const t = useTranslations("applications.landlord.detail");
  const kinds = useTranslations("applications.file.proof.kinds");
  if (!detail.documents) {
    const withFiles = detail.proofKinds.some((kind) => kind === "RENT_PAYMENT" || kind === "INCOME_ATTESTATION");
    return withFiles ? <Locked>{t("documentsLocked")}</Locked> : null;
  }
  return (
    <div className="grid gap-1">
      <p className="text-muted-foreground text-xs">{t("stamp")}</p>
      <ul className="grid gap-1 text-sm">
        {detail.documents.map((document) => (
          <li key={document.id}>
            <a
              className="inline-flex items-center gap-2 underline"
              href={`/api/bff/applications/document?application=${detail.id}&document=${document.id}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <FileText aria-hidden className="size-4" />
              {kinds(document.proofKind)} · {document.fileName}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Decide({ detail, onOutcome }: { detail: ApplicationDetail; onOutcome: (o: DetailOutcome) => void }) {
  const t = useTranslations("applications.landlord.detail");
  const reasons = useTranslations("applications.reasons");
  const id = useId();
  const [choice, setChoice] = useState<DecisionKind | undefined>(undefined);
  const [pending, start] = useTransition();
  const open = ["SUBMITTED", "UNDER_REVIEW", "WAITLISTED"].includes(detail.state);
  if (!open) return null;
  return (
    <Section title={t("decide")}>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={choice === "ACCEPTED" ? "default" : "outline"}
          onClick={() => setChoice("ACCEPTED")}
        >
          {t("accept")}
        </Button>
        {detail.state === "WAITLISTED" ? null : (
          <Button
            type="button"
            variant={choice === "WAITLISTED" ? "default" : "outline"}
            onClick={() => setChoice("WAITLISTED")}
          >
            {t("waitlist")}
          </Button>
        )}
        <Button
          type="button"
          variant={choice === "DECLINED" ? "default" : "outline"}
          onClick={() => setChoice("DECLINED")}
        >
          {t("decline")}
        </Button>
      </div>
      {choice ? (
        <form
          className="grid gap-2"
          action={(data) => start(async () => onOutcome(await decideAction(detail.id, data)))}
        >
          <input type="hidden" name="decision" value={choice} />
          {choice === "DECLINED" ? (
            <div className="grid gap-1 text-sm">
              <label htmlFor={`${id}-reason`}>{t("reason")}</label>
              <NativeSelect id={`${id}-reason`} name="reason" defaultValue="" required className="w-full">
                <option value="" disabled>
                  {t("chooseReason")}
                </option>
                {DECLINE_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reasons(reason)}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ) : null}
          <div>
            <Button type="submit" disabled={pending}>
              {t("confirm")}
            </Button>
          </div>
        </form>
      ) : null}
    </Section>
  );
}

function Hold({ detail, onOutcome }: { detail: ApplicationDetail; onOutcome: (o: DetailOutcome) => void }) {
  const t = useTranslations("applications.landlord.detail");
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  if (detail.anonymizedAt) return null;
  if (detail.legalHoldReason) {
    return (
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => start(async () => onOutcome(await releaseHoldAction(detail.id)))}
      >
        {t("release")}
      </Button>
    );
  }
  return (
    <>
      <Button type="button" variant="ghost" onClick={() => setOpen(true)}>
        {t("hold")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("holdTitle")}</DialogTitle>
            <DialogDescription>{t("holdDescription")}</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-3"
            action={(data) =>
              start(async () => {
                const outcome = await setHoldAction(detail.id, data);
                onOutcome(outcome);
                if (outcome.status === "done") setOpen(false);
              })
            }
          >
            <div className="grid gap-1 text-sm">
              <label htmlFor={`${id}-hold`}>{t("holdReason")}</label>
              <Textarea id={`${id}-hold`} name="reason" maxLength={HOLD_MAX} rows={3} required />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {t("holdConfirm")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Notes({ detail, onOutcome }: { detail: ApplicationDetail; onOutcome: (o: DetailOutcome) => void }) {
  const t = useTranslations("applications.landlord.detail");
  const purposes = useTranslations("applications.file.consents.purposes");
  const format = useFormatter();
  const id = useId();
  const [pending, start] = useTransition();
  const [text, setText] = useState("");
  const asked = detail.consents.map((one) => one.purpose);
  return (
    <Section title={t("notes")}>
      <p className="text-muted-foreground text-xs">{t("notesHint")}</p>
      <ul className="grid gap-2 text-sm">
        {detail.notes.map((note) => (
          <li key={note.id} className="rounded-md border p-2">
            <p className="whitespace-pre-line">{note.text}</p>
            <p className="text-muted-foreground text-xs">
              {format.dateTime(new Date(note.createdAt), {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: TIME_ZONE,
              })}
              {note.purpose ? ` · ${purposes(note.purpose)}` : ""}
            </p>
            {note.consentWithdrawnAt ? (
              <Badge variant="secondary">
                {t("consentGone", {
                  date: format.dateTime(new Date(note.consentWithdrawnAt), { dateStyle: "medium" }),
                })}
              </Badge>
            ) : null}
          </li>
        ))}
      </ul>
      {detail.anonymizedAt ? null : (
        <form
          className="grid gap-2"
          action={(data) =>
            start(async () => {
              const outcome = await addNoteAction(detail.id, data);
              onOutcome(outcome);
              if (outcome.status === "done") setText("");
            })
          }
        >
          <label htmlFor={`${id}-note`} className="sr-only">
            {t("notes")}
          </label>
          <Textarea
            id={`${id}-note`}
            name="text"
            rows={2}
            maxLength={NOTE_MAX}
            placeholder={t("notePlaceholder")}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label htmlFor={`${id}-purpose`}>{t("notePurpose")}</label>
            <NativeSelect id={`${id}-purpose`} name="purpose" defaultValue="">
              <option value="">{t("noPurpose")}</option>
              {asked.map((purpose) => (
                <option key={purpose} value={purpose}>
                  {purposes(purpose)}
                </option>
              ))}
            </NativeSelect>
            <Button type="submit" size="sm" disabled={pending || text.trim() === ""}>
              {t("addNote")}
            </Button>
          </div>
        </form>
      )}
    </Section>
  );
}

/** One application for the landlord: what the consents allow, the criteria, the decision and what follows it. */
export function ApplicationDetailView({ applicationId }: { applicationId: string }) {
  const t = useTranslations("applications.landlord.detail");
  const problems = useTranslations("applications.problems");
  const states = useTranslations("applications.file.status.states");
  const kinds = useTranslations("applications.file.proof.kinds");
  const purposes = useTranslations("applications.file.consents.purposes");
  const consentT = useTranslations("applications.file.consents");
  const reasons = useTranslations("applications.reasons");
  const project = useTranslations("applications.file.project");
  const listings = useTranslations("listings");
  const format = useFormatter();
  const [detail, setDetail] = useState<ApplicationDetail | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [outcome, setOutcome] = useState<ApplicationOutcome | undefined>(undefined);
  const [leaseId, setLeaseId] = useState<string | undefined>(undefined);
  const [pending, start] = useTransition();

  useEffect(() => {
    void loadApplicationAction(applicationId).then((result) => {
      if (result.detail) setDetail(result.detail);
      else setFailed(true);
    });
  }, [applicationId]);

  const apply = (result: DetailOutcome) => {
    setOutcome(result);
    if (result.detail) setDetail(result.detail);
  };
  if (failed) return <Callout tone="danger">{t("unavailable")}</Callout>;
  if (!detail) {
    return (
      <p role="status" className="text-muted-foreground p-4 text-sm">
        {t("loading")}
      </p>
    );
  }
  const day = (value: string) => format.dateTime(new Date(value), { dateStyle: "long" });
  const yesNo = (value: boolean | null | undefined) => {
    if (value === null || value === undefined) return "—";
    return value ? project("yes") : project("no");
  };
  const consentLabel = (state: ReturnType<typeof consentOf>) => {
    if (state?.granted && state.grantedAt) return consentT("granted", { date: day(state.grantedAt) });
    if (state?.withdrawnAt) return consentT("withdrawn", { date: day(state.withdrawnAt) });
    return "—";
  };
  const key = outcome ? applicationProblem(outcome) : undefined;
  const lease = leaseId ?? detail.leaseId;
  return (
    <div className="grid gap-5 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{states(detail.state)}</Badge>
        {detail.decision && detail.decidedAt ? (
          <span className="text-muted-foreground text-xs">
            {t("decidedOn", { decision: states(detail.decision), date: day(detail.decidedAt) })}
            {detail.declineReason ? ` · ${reasons(detail.declineReason)}` : ""}
          </span>
        ) : null}
      </div>
      {key ? (
        <Callout tone="danger" role="alert">
          {refusalMessage(outcome as ApplicationOutcome) ?? problems(key as never)}
        </Callout>
      ) : null}
      {detail.legalHoldReason && detail.legalHoldSince ? (
        <Callout tone="warning">
          {t("holdSince", { date: day(detail.legalHoldSince), reason: detail.legalHoldReason })}
        </Callout>
      ) : null}

      <Section title={t("people")}>
        <ul className="grid gap-1 text-sm">
          {detail.applicants.map((person) => (
            <li key={`${person.name}-${person.email ?? ""}`}>
              <span className="font-medium">{person.name}</span>
              {person.email ? ` · ${person.email}` : ""}
              {person.phone ? ` · ${person.phone}` : ""}
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("project")}>
        <ul className="grid gap-1 text-sm">
          {detail.moveInDate ? (
            <li>
              {project("moveIn")} : {day(detail.moveInDate)}
            </li>
          ) : null}
          {detail.adultsCount ? (
            <li>
              {project("adults")} : {detail.adultsCount}
            </li>
          ) : null}
          <li>
            {t("pets", { value: yesNo(detail.pets) })}
            {detail.pets && detail.petType ? ` (${detail.petType})` : ""}
          </li>
          <li>{t("smoker", { value: yesNo(detail.smoker) })}</li>
          {detail.currentAddress ? <li>{t("address", { value: detail.currentAddress })}</li> : null}
          {detail.currentSince ? <li>{t("since", { date: day(detail.currentSince) })}</li> : null}
        </ul>
        {detail.message ? (
          <blockquote className="border-l-2 pl-3 text-sm whitespace-pre-line">{detail.message}</blockquote>
        ) : null}
      </Section>

      <Section title={t("criteria")}>
        {detail.criteria.length === 0 ? <p className="text-muted-foreground text-sm">{t("criteriaNone")}</p> : null}
        <ul className="grid gap-1 text-sm">
          {detail.criteria.map((criterion) => (
            <li key={criterion.criterion}>
              <span className="font-medium">{listings(`criteria.${criterion.criterion}` as never)}</span>
              <span className="text-muted-foreground block text-xs">
                {criterion.evidence.length === 0
                  ? t("noEvidence")
                  : t("evidence", { list: criterion.evidence.map((kind) => kinds(kind)).join(", ") })}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("proofs")}>
        <ul className="grid gap-1 text-sm">
          {detail.proofKinds.map((kind) => (
            <li key={kind}>{kinds(kind)}</li>
          ))}
        </ul>
        {detail.proofKinds.includes("LANDLORD_REFERENCE") ? (
          <Reach label={t("reference")} value={detail.reference} locked={t("referenceLocked")} />
        ) : null}
        {detail.proofKinds.includes("GUARANTOR") ? (
          <Reach label={t("guarantor")} value={detail.guarantor} locked={t("guarantorLocked")} />
        ) : null}
        <Documents detail={detail} />
        {detail.rentalRecord ? <SharedRecordView record={detail.rentalRecord} /> : null}
      </Section>

      <Section title={t("consents")}>
        <ul className="grid gap-1 text-sm">
          {detail.consents.map((consent) => {
            const state = consentOf(detail.consents, consent.purpose);
            return (
              <li key={consent.purpose} className="flex flex-wrap items-center gap-2">
                {purposes(consent.purpose)}
                <Badge variant={state?.granted ? "default" : "secondary"}>{consentLabel(state)}</Badge>
              </li>
            );
          })}
        </ul>
      </Section>

      <Notes detail={detail} onOutcome={apply} />
      <Decide detail={detail} onOutcome={apply} />

      <div className="flex flex-wrap gap-2 border-t pt-4">
        {detail.state === "ACCEPTED" && lease ? (
          <Button asChild>
            <Link href={`/leases/${lease}` as `/${string}`}>{t("openLease")}</Link>
          </Button>
        ) : null}
        {detail.state === "ACCEPTED" && !lease ? (
          <Button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const result = await prepareLeaseAction(detail.id);
                setOutcome(result);
                if (result.leaseId) setLeaseId(result.leaseId);
              })
            }
          >
            {t("prepareLease")}
          </Button>
        ) : null}
        {(detail.state === "DECLINED" || detail.state === "WAITLISTED") && !detail.anonymizedAt ? (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => start(async () => apply(await requestWaitlistAction(detail.id)))}
          >
            {t("askWaitlist")}
          </Button>
        ) : null}
        <Hold detail={detail} onOutcome={apply} />
      </div>
      {detail.waitlistRequestedAt ? (
        <p className="text-muted-foreground text-xs">{t("waitlistAsked", { date: day(detail.waitlistRequestedAt) })}</p>
      ) : null}
      {detail.anonymizedAt ? (
        <p className="text-muted-foreground text-xs">{t("anonymized", { date: day(detail.anonymizedAt) })}</p>
      ) : null}
      {!detail.anonymizedAt && detail.anonymizationOn ? (
        <p className="text-muted-foreground text-xs">{t("anonymizationOn", { date: day(detail.anonymizationOn) })}</p>
      ) : null}
    </div>
  );
}
