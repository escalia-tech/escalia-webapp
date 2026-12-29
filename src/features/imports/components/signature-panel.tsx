"use client";

import { useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SuccessToast } from "@/components/feedback/success-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { inviteAction } from "@/features/leases/server/leases.actions";
import type { InviteOutcome } from "@/features/leases/server/leases.service";
import { useHydrated } from "@/hooks/use-hydrated";
import { useRouter } from "@/i18n/navigation";

import {
  CONFIRM_REASONS,
  type ConfirmReason,
  centsText,
  fileContentHref,
  lineTitleKey,
  needsReason,
  openingBalanceCents,
  reviewFailureKey,
  type SignatureCheck,
  signatureCropStyle,
} from "../schemas/lease-batches.schema";
import { confirmImportedLeaseAction, confirmImportedLeasesAction } from "../server/lease-batches.actions";
import type { ReviewOutcome } from "../server/lease-batches.service";

const VERDICT_TONE = { MARK: "secondary", EMPTY: "destructive", UNSURE: "outline" } as const;

/** BR-16: show the signature box itself from the authenticated, uncached page image. */
function SignatureCrop({ fileId, line }: { fileId: string; line: NonNullable<SignatureCheck["lines"][number]> }) {
  const box = line.box;
  const [size, setSize] = useState<{ width: number; height: number }>();
  if (!box) return null;
  const crop = size ? signatureCropStyle(box, size) : undefined;
  return (
    <figure className="grid w-40 gap-1">
      <figcaption className="text-muted-foreground text-xs">
        Signature evidence · {line.role} {line.rank}
      </figcaption>
      <div
        className="relative overflow-hidden rounded border bg-white"
        style={{ aspectRatio: `${box.width} / ${box.height}` }}
      >
        {/* biome-ignore lint/performance/noImgElement: authenticated PDF page image, never cached */}
        <img
          src={fileContentHref(fileId, box.page)}
          alt=""
          className="absolute max-w-none"
          style={crop}
          onLoad={(event) =>
            setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })
          }
        />
      </div>
    </figure>
  );
}

/** Runs a confirmation, then reloads the page, or shows why it did not go through. */
function useConfirm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [failure, setFailure] = useState<ReturnType<typeof reviewFailureKey>>();
  function run(action: () => Promise<ReviewOutcome<unknown>>) {
    start(async () => {
      let outcome: ReviewOutcome<unknown>;
      try {
        outcome = await action();
      } catch {
        outcome = { status: "refused", reason: undefined, message: undefined };
      }
      setFailure(outcome.status === "done" ? undefined : reviewFailureKey(outcome));
      if (outcome.status === "done") router.refresh();
    });
  }
  return { pending, failure, run };
}

/**
 * FR-PORT-03 BR-16 to BR-18: the signature lines of section H, each with what its box holds. While the lease is
 * RECORDED the landlord ticks the lines checked by eye, states it was signed by all parties and confirms it; a line not
 * detected needs a reason ("Confirmer malgré tout").
 */
export function SignaturePanel({ check }: { check: SignatureCheck }) {
  const t = useTranslations("imports.leases.signatures");
  const tLeases = useTranslations("imports.leases");
  const { pending, failure, run } = useConfirm();
  // A tick made before the page is hydrated would be lost (the pitch run saw it): the boxes wait for it.
  const hydrated = useHydrated();
  const [verified, setVerified] = useState<string[]>([]);
  const [statement, setStatement] = useState(false);
  const [reason, setReason] = useState<ConfirmReason | "">("");
  const [reasonText, setReasonText] = useState("");
  const [balance, setBalance] = useState(centsText(check.openingBalanceCents));
  const [balanceOn, setBalanceOn] = useState(check.openingDate ?? "");
  const balanceCents = openingBalanceCents(balance);
  const recorded = check.leaseStatus === "RECORDED";
  const anyway = needsReason(check.lines, verified);
  return (
    <section className="grid gap-3 rounded-md border p-3 text-sm" aria-labelledby="signatures-title">
      <h2 id="signatures-title" className="font-semibold">
        {t("title")}
      </h2>
      {recorded ? <Callout tone="info">{t("banner")}</Callout> : null}
      <p className="text-muted-foreground text-xs">{t("proof")}</p>
      {check.lines.length === 0 ? <p className="text-muted-foreground">{t("noLines")}</p> : null}
      <ul className="grid gap-2">
        {check.lines.map((line) => (
          <li key={line.label} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
            <span>
              {t(lineTitleKey(line), { rank: line.rank })}
              {line.name ? ` · ${line.name}` : ""}
              {line.signedOn
                ? ` · Signed ${new Intl.DateTimeFormat("en-CA", { dateStyle: "medium" }).format(new Date(`${line.signedOn}T00:00:00`))}`
                : ""}
            </span>
            <span className="flex items-center gap-3">
              <Badge variant={VERDICT_TONE[line.verdict]}>{t(`verdicts.${line.verdict}`)}</Badge>
              {recorded && line.verdict === "UNSURE" ? (
                <span className="flex items-center gap-2">
                  <Checkbox
                    id={`verified-${line.label}`}
                    checked={verified.includes(line.label)}
                    disabled={pending || !hydrated}
                    onCheckedChange={(checked) =>
                      setVerified((all) =>
                        checked === true ? [...all, line.label] : all.filter((label) => label !== line.label),
                      )
                    }
                  />
                  <label htmlFor={`verified-${line.label}`}>{t("checked")}</label>
                </span>
              ) : null}
            </span>
            {check.fileId && line.box ? <SignatureCrop fileId={check.fileId} line={line} /> : null}
          </li>
        ))}
      </ul>
      {recorded ? (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            run(() =>
              confirmImportedLeaseAction(check.leaseId, {
                statement,
                verifiedLines: verified,
                reason: anyway && reason ? reason : null,
                reasonText: anyway && reason === "OTHER" ? reasonText : null,
                openingBalanceCents: balanceCents ?? null,
                openingDate: balanceOn || null,
              }),
            );
          }}
        >
          {anyway ? (
            <div className="grid gap-2">
              <label htmlFor="confirm-reason" className="font-medium">
                {t("reason")}
              </label>
              <NativeSelect
                id="confirm-reason"
                value={reason}
                disabled={pending}
                onChange={(event) => setReason(event.currentTarget.value as ConfirmReason | "")}
              >
                <NativeSelectOption value="">{t("chooseReason")}</NativeSelectOption>
                {CONFIRM_REASONS.map((code) => (
                  <NativeSelectOption key={code} value={code}>
                    {t(`reasons.${code}`)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {reason === "OTHER" ? (
                <Textarea
                  aria-label={t("reasonText")}
                  maxLength={500}
                  value={reasonText}
                  disabled={pending}
                  onChange={(event) => setReasonText(event.currentTarget.value)}
                />
              ) : null}
            </div>
          ) : null}
          <fieldset className="grid gap-2 rounded-md border p-3" data-testid="opening-balance">
            <legend className="px-1 font-medium">{t("balance.title")}</legend>
            <p className="text-muted-foreground text-xs">{t("balance.hint")}</p>
            <div className="flex flex-wrap items-end gap-3">
              <span className="grid gap-1">
                <label htmlFor="opening-balance">{t("balance.amount")}</label>
                <Input
                  id="opening-balance"
                  inputMode="decimal"
                  className="w-36"
                  value={balance}
                  disabled={pending}
                  aria-invalid={balanceCents === undefined}
                  aria-describedby={balanceCents === undefined ? "opening-balance-error" : undefined}
                  onChange={(event) => setBalance(event.currentTarget.value)}
                />
              </span>
              <span className="grid gap-1">
                <label htmlFor="opening-date">{t("balance.date")}</label>
                <Input
                  id="opening-date"
                  type="date"
                  className="w-44"
                  value={balanceOn}
                  disabled={pending}
                  onChange={(event) => setBalanceOn(event.currentTarget.value)}
                />
              </span>
            </div>
            {balanceCents === undefined ? (
              <p id="opening-balance-error" className="text-destructive text-xs">
                {t("balance.invalid")}
              </p>
            ) : null}
          </fieldset>
          <span className="flex items-center gap-2">
            <Checkbox
              id="confirm-statement"
              checked={statement}
              disabled={pending || !hydrated}
              onCheckedChange={(checked) => setStatement(checked === true)}
            />
            <label htmlFor="confirm-statement">{t("statement")}</label>
          </span>
          <div>
            <Button
              type="submit"
              disabled={pending || !statement || (anyway && reason === "") || balanceCents === undefined}
            >
              {anyway ? t("confirmAnyway") : t("confirm")}
            </Button>
          </div>
          {failure ? <Callout tone="danger">{tLeases(failure)}</Callout> : null}
        </form>
      ) : null}
      {check.confirmedAt ? (
        <p className="text-muted-foreground">
          {t("confirmedAt", { at: check.confirmedAt.slice(0, 10) })}
          {check.reason ? ` · ${t(`reasons.${check.reason}`)}` : ""}
          {check.reasonText ? ` : ${check.reasonText}` : ""}
        </p>
      ) : null}
      {check.confirmedAt ? <InviteLeaseTenants leaseId={check.leaseId} /> : null}
    </section>
  );
}

/**
 * FR-PORT-03 BR-22: nothing is sent when a lease is confirmed; once it is, this button sends its tenants the link to
 * join Escalia (those who have not joined, with an email).
 */
export function InviteLeaseTenants({ leaseId }: { leaseId: string }) {
  const t = useTranslations("imports.leases.signatures");
  const tLeases = useTranslations("leases");
  const [pending, start] = useTransition();
  const [outcome, setOutcome] = useState<InviteOutcome | undefined>();
  return (
    <div className="grid gap-2">
      <p className="text-muted-foreground">{t("inviteHint")}</p>
      <div>
        <Button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              try {
                setOutcome(await inviteAction(leaseId));
              } catch {
                setOutcome({ status: "refused", reason: undefined, message: undefined });
              }
            })
          }
        >
          {t("invite")}
        </Button>
      </div>
      <div aria-live="polite">
        {outcome?.status === "sent" ? (
          <SuccessToast message={tLeases("invitations.sent", { count: outcome.count })} of={outcome} />
        ) : null}
        {outcome?.status === "invalid" ? <Callout tone="danger">{tLeases("invalid.id")}</Callout> : null}
        {outcome?.status === "refused" ? (
          <Callout tone="danger">
            {outcome.reason ? tLeases(`refusals.${outcome.reason}`) : (outcome.message ?? tLeases("refused"))}
          </Callout>
        ) : null}
      </div>
    </div>
  );
}

/** BR-20 "Confirmer les {n} baux signés": the imported leases whose signatures were all detected. */
export function ConfirmSignedButton({ batchId, count }: { batchId: string; count: number }) {
  const t = useTranslations("imports.leases.signatures");
  const tLeases = useTranslations("imports.leases");
  const { pending, failure, run } = useConfirm();
  const [statement, setStatement] = useState(false);
  if (count === 0) return null;
  return (
    <div className="grid gap-2 text-sm">
      <span className="flex items-center gap-2">
        <Checkbox
          id="confirm-all-statement"
          checked={statement}
          disabled={pending}
          onCheckedChange={(checked) => setStatement(checked === true)}
        />
        <label htmlFor="confirm-all-statement">{t("statementAll")}</label>
      </span>
      <p className="text-muted-foreground text-xs">{t("balance.batch")}</p>
      <div>
        <Button
          type="button"
          disabled={pending || !statement}
          onClick={() => run(() => confirmImportedLeasesAction(batchId))}
        >
          {t("confirmAll", { count })}
        </Button>
      </div>
      {failure ? <Callout tone="danger">{tLeases(failure)}</Callout> : null}
    </div>
  );
}
