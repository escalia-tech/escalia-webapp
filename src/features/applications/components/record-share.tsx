"use client";

import { useId, useState, useTransition } from "react";

import { HistoryIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Link } from "@/i18n/navigation";

import {
  type ApplicantFile,
  type ApplicationOutcome,
  applicationProblem,
  refusalMessage,
  SHARE_PERIODS,
  type SharePeriod,
  shareActive,
  withPeriod,
} from "../schemas/applications.schema";
import { attachRecordAction, withdrawConsentAction } from "../server/applications.actions";
import type { FileOutcome } from "../server/applications.service";

/**
 * FR-TEN-05 BR-6, option A: "Joindre mon historique Escalia". The applicant signs in to their own Escalia account in
 * this browser; the account's email must be the application's. A separate consent names the period; a copy of the
 * record as it is now goes with the application, and can be withdrawn at any time.
 */
export function RecordShareCard({
  file,
  signedIn,
  loginHref,
  canAttach,
  onFile,
}: {
  file: ApplicantFile;
  signedIn: boolean;
  loginHref: `/${string}`;
  canAttach: boolean;
  onFile: (outcome: FileOutcome) => void;
}) {
  const t = useTranslations("applications.file.record");
  const problems = useTranslations("applications.problems");
  const format = useFormatter();
  const id = useId();
  const [period, setPeriod] = useState<SharePeriod>("LAST_24");
  const [agree, setAgree] = useState(false);
  const [outcome, setOutcome] = useState<ApplicationOutcome | undefined>(undefined);
  const [pending, start] = useTransition();
  const share = file.rentalRecordShare;
  const active = shareActive(share);
  const text = file.consentTexts.find((one) => one.purpose === "ESCALIA_HISTORY_SHARE");
  const day = (value: string) => format.dateTime(new Date(value), { dateStyle: "long" });
  const done = (result: FileOutcome) => {
    setOutcome(result);
    onFile(result);
  };
  const problem = outcome ? applicationProblem(outcome) : undefined;
  const mismatch = outcome?.status === "refused" && outcome.code === "screening.rental_record.email_mismatch";
  const none = outcome?.status === "refused" && outcome.code === "screening.rental_record.none";
  const signedOut = outcome?.status === "refused" && outcome.code === "auth.unauthenticated";

  return (
    <section aria-labelledby={`${id}-title`} className="bg-muted/30 grid gap-3 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`${id}-title`} className="flex items-center gap-2 font-medium">
          <HistoryIcon aria-hidden className="size-4" />
          {t("title")}
        </h3>
        {share && active ? <Badge>{t("shared", { date: day(share.sharedAt) })}</Badge> : null}
        {share?.withdrawnAt ? (
          <Badge variant="secondary">{t("withdrawn", { date: day(share.withdrawnAt) })}</Badge>
        ) : null}
      </div>
      {share && active ? (
        <>
          <p>
            {t("sharedWhat", { period: t(`periods.${share.period}`) })}{" "}
            {share.includeRent ? t("withRent") : t("withoutRent")}
          </p>
          <p className="text-muted-foreground text-xs">{t("sharedHint")}</p>
          <div>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => start(async () => done(await withdrawConsentAction(file.id, "ESCALIA_HISTORY_SHARE")))}
            >
              {t("withdraw")}
            </Button>
          </div>
        </>
      ) : null}
      {!active && canAttach ? <p className="text-muted-foreground">{t("intro")}</p> : null}
      {!active && canAttach && (!signedIn || signedOut) ? (
        <div className="grid gap-2">
          <p>{t("signIn")}</p>
          <div>
            <Button asChild variant="outline">
              <Link href={loginHref}>{t("signInAction")}</Link>
            </Button>
          </div>
        </div>
      ) : null}
      {!active && canAttach && signedIn && !signedOut && text ? (
        <form
          className="grid gap-3"
          action={(form) => start(async () => done(await attachRecordAction(file.id, form)))}
        >
          <input type="hidden" name="consentTextId" value={text.id} />
          <fieldset className="grid gap-1">
            <legend className="mb-1 font-medium">{t("period")}</legend>
            {SHARE_PERIODS.map((one) => (
              <label key={one} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="period"
                  value={one}
                  checked={period === one}
                  onChange={() => setPeriod(one)}
                />
                {t(`periods.${one}`)}
              </label>
            ))}
          </fieldset>
          <div className="flex items-start gap-2">
            <Checkbox id={`${id}-rent`} name="includeRent" className="mt-0.5" />
            <label htmlFor={`${id}-rent`} className="grid gap-0.5">
              <span>{t("includeRent")}</span>
              <span className="text-muted-foreground text-xs">{t("includeRentHint")}</span>
            </label>
          </div>
          <blockquote className="text-muted-foreground border-l-2 pl-3 whitespace-pre-line">
            {withPeriod(text.text, t(`periods.${period}`))}
            <span className="mt-1 block text-xs">{t("version", { version: text.version })}</span>
          </blockquote>
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${id}-agree`}
              name="agree"
              checked={agree}
              onCheckedChange={(value) => setAgree(value === true)}
            />
            <label htmlFor={`${id}-agree`}>{t("agree")}</label>
          </div>
          <div>
            <Button type="submit" disabled={!agree || pending}>
              {pending ? t("attaching") : t("attach")}
            </Button>
          </div>
        </form>
      ) : null}
      {mismatch ? <Callout tone="warning">{t("mismatch")}</Callout> : null}
      {none ? <Callout tone="info">{t("none")}</Callout> : null}
      {problem && !mismatch && !none && !signedOut && outcome ? (
        <Callout tone="danger" role="alert">
          {refusalMessage(outcome) ?? problems(problem as never)}
        </Callout>
      ) : null}
    </section>
  );
}
