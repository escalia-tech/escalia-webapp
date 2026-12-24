"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SuccessToast } from "@/components/feedback/success-toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";

import {
  type BatchRefusalKey,
  type ExtractedField,
  type FileState,
  LEASE_PAY_METHODS,
  type LeaseFileReason,
  MAX_LEASE_FILES,
  payMethods,
  reviewFailureKey,
} from "../schemas/lease-batches.schema";
import {
  changeExtractedFieldAction,
  importReadyLeasesAction,
  inviteImportedTenantsAction,
  openLeaseBatchAction,
  retryImportFileAction,
  sendLeaseFileAction,
  skipImportFileAction,
} from "../server/lease-batches.actions";
import type { ReviewOutcome, SendOutcome } from "../server/lease-batches.service";

/** "Importer mes baux signés": opens an empty batch and goes to its drop zone. */
export function OpenBatchButton() {
  const t = useTranslations("imports.leases");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <div className="grid gap-2">
      <div>
        <Button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const outcome = await openLeaseBatchAction();
              if (outcome.status === "done") router.push(`/imports/leases/${outcome.batchId}`);
              else setFailed(true);
            })
          }
        >
          {t("start")}
        </Button>
      </div>
      {failed ? <Callout tone="danger">{t("refused")}</Callout> : null}
    </div>
  );
}

type Line = { id: number; name: string; outcome: SendOutcome | "sending" | "waiting" };
type LineKey =
  | `progress.${"sending" | "waiting"}`
  | `states.${FileState}`
  | `invalid.${LeaseFileReason | "id"}`
  | `refusals.${BatchRefusalKey}`
  | "refused";

/** The message key of one line of the drop zone, from what the core answered for that file. */
export function lineKey(outcome: Line["outcome"]): LineKey {
  if (outcome === "sending" || outcome === "waiting") return `progress.${outcome}`;
  if (outcome.status === "done") return `states.${outcome.file.state}`;
  if (outcome.status === "invalid") return `invalid.${outcome.reason}`;
  return outcome.reason ? `refusals.${outcome.reason}` : "refused";
}

/**
 * Step "1. Déposer": up to 50 signed leases (PDF or photos, 15 MB each), sent one after the other with a line each,
 * so a refused file never stops the others (BR-1, BR-2, section 7).
 */
export function LeaseDropZone({ batchId, room }: { batchId: string; room: number }) {
  const t = useTranslations("imports.leases");
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [tooMany, setTooMany] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function send(files: File[]) {
    setTooMany(files.length > room);
    const kept = files.slice(0, room);
    setLines(kept.map((file, id) => ({ id, name: file.name, outcome: "waiting" })));
    setBusy(true);
    for (const [index, file] of kept.entries()) {
      setLines((all) => all.map((line, at) => (at === index ? { ...line, outcome: "sending" } : line)));
      const form = new FormData();
      form.set("file", file);
      let outcome: SendOutcome;
      try {
        outcome = await sendLeaseFileAction(batchId, form);
      } catch {
        outcome = { status: "refused", reason: undefined, message: undefined };
      }
      setLines((all) => all.map((line, at) => (at === index ? { ...line, outcome } : line)));
    }
    setBusy(false);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div className="grid gap-3">
      <label
        className="border-input bg-muted/30 grid cursor-pointer gap-2 rounded-lg border-2 border-dashed p-6 text-center text-sm"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          if (!busy) void send(Array.from(event.dataTransfer.files));
        }}
      >
        <span>{t("drop", { max: MAX_LEASE_FILES })}</span>
        <span className="text-muted-foreground text-xs">{t("scanTip")}</span>
        <input
          ref={input}
          type="file"
          multiple
          disabled={busy || room === 0}
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          className="mx-auto text-sm"
          onChange={(event) => void send(Array.from(event.currentTarget.files ?? []))}
        />
      </label>
      {room === 0 ? <Callout tone="info">{t("refusals.full")}</Callout> : null}
      {tooMany ? <Callout tone="warning">{t("tooMany", { room })}</Callout> : null}
      {lines.length > 0 ? (
        <ul className="grid gap-1 text-sm" aria-live="polite">
          {lines.map((line) => (
            <li key={line.id} className="flex justify-between gap-3 border-b py-1">
              <span className="truncate">{line.name}</span>
              <span className="text-muted-foreground">{t(lineKey(line.outcome))}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** While a file is being read the batch page refreshes itself every few seconds, for 3 minutes at most. */
export function RefreshWhileReading({ reading }: { reading: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!reading) return;
    let remaining = 45;
    const timer = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) window.clearInterval(timer);
      router.refresh();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [reading, router]);
  return null;
}

/** Runs a review action, then reloads the page, or shows why the core refused it. */
function useReview() {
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

/** One field of the review (BR-12, BR-14): the value can be typed again, and a value to check can be ticked as verified. */
export function FieldEditor({
  fileId,
  field,
  label,
  status,
  page,
  editable,
  onFocus,
  onDraft,
}: {
  fileId: string;
  field: ExtractedField;
  label: string;
  status: string;
  page: string;
  editable: boolean;
  /** The field took the focus: the page beside the review frames where it was read. */
  onFocus?: () => void;
  /** A value typed and not saved yet (undefined once it matches the saved one), for "Enregistrer et passer au suivant". */
  onDraft?: (value: string | undefined) => void;
}) {
  const t = useTranslations("imports.leases");
  const { pending, failure, run } = useReview();
  const [value, setValue] = useState(field.value ?? "");
  const inputId = `field-${field.path}`;
  let border = "";
  if (field.status === "MISSING" && field.required) border = "border-red-500";
  else if (field.status === "UNCERTAIN" && !field.verified) border = "border-amber-500";
  return (
    <form
      onFocus={onFocus}
      className={`grid gap-2 rounded-md border p-2 text-sm ${border}`}
      onSubmit={(event) => {
        event.preventDefault();
        run(() => changeExtractedFieldAction(fileId, { path: field.path, value }));
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <label id={`${inputId}-label`} htmlFor={inputId} className="font-medium">
          {label}
        </label>
        <span className="text-muted-foreground text-xs">{status}</span>
      </div>
      <div className="flex gap-2">
        {field.path === "payment_methods" ? (
          <PayMethodsInput
            id={inputId}
            value={value}
            disabled={!editable || pending}
            onChange={(typed) => {
              setValue(typed);
              onDraft?.(typed === (field.value ?? "") ? undefined : typed);
            }}
          />
        ) : (
          <Input
            id={inputId}
            value={value}
            disabled={!editable || pending}
            onChange={(event) => {
              const typed = event.currentTarget.value;
              setValue(typed);
              onDraft?.(typed === (field.value ?? "") ? undefined : typed);
            }}
          />
        )}
        {editable && value !== (field.value ?? "") ? (
          <Button type="submit" size="sm" pending={pending}>
            {t("save")}
          </Button>
        ) : null}
      </div>
      {field.corrected ? (
        <span className="text-muted-foreground text-xs">{t("readValue", { value: field.extractedValue ?? "-" })}</span>
      ) : null}
      {field.source ? <span className="text-muted-foreground text-xs">{page}</span> : null}
      {field.status === "UNCERTAIN" && field.value ? (
        <span className="flex items-center gap-2">
          <Checkbox
            id={`${inputId}-verified`}
            checked={field.verified}
            disabled={!editable || pending}
            onCheckedChange={(checked) =>
              run(() => changeExtractedFieldAction(fileId, { path: field.path, verified: checked === true }))
            }
          />
          <label htmlFor={`${inputId}-verified`}>{t("verified")}</label>
        </span>
      ) : null}
      {failure ? <Callout tone="danger">{t(failure)}</Callout> : null}
    </form>
  );
}

/** Section D: the ways to pay, one box each, written back as the core reads them ("CASH,ELECTRONIC_TRANSFER"). */
function PayMethodsInput({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("imports.leases.payMethods");
  const chosen = payMethods(value);
  return (
    <fieldset id={id} className="grid gap-1" aria-labelledby={`${id}-label`} aria-describedby={`${id}-hint`}>
      {LEASE_PAY_METHODS.map((method) => (
        <span key={method} className="flex items-center gap-2">
          <Checkbox
            id={`${id}-${method}`}
            checked={chosen.includes(method)}
            disabled={disabled}
            onCheckedChange={(checked) =>
              onChange(
                LEASE_PAY_METHODS.filter((one) => (one === method ? checked === true : chosen.includes(one))).join(","),
              )
            }
          />
          <label htmlFor={`${id}-${method}`}>{t(method)}</label>
        </span>
      ))}
      <span id={`${id}-hint`} className="text-muted-foreground text-xs">
        {t("hint")}
      </span>
    </fieldset>
  );
}

/** BR-14b: puts the address a slip most likely stands for in the field, in one click. */
export function UseSuggestion({ fileId, path, suggestion }: { fileId: string; path: string; suggestion: string }) {
  const t = useTranslations("imports.leases");
  const { pending, failure, run } = useReview();
  return (
    <span className="mt-2 grid gap-1">
      <span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => run(() => changeExtractedFieldAction(fileId, { path, value: suggestion }))}
        >
          {t("useSuggestion", { suggestion })}
        </Button>
      </span>
      {failure ? <span className="text-destructive text-sm">{t(failure)}</span> : null}
    </span>
  );
}

/** "Mettre de côté" for a file not yet created, and "Relire" for an unreadable one. */
export function FileActions({ fileId, state }: { fileId: string; state: FileState }) {
  const t = useTranslations("imports.leases");
  const { pending, failure, run } = useReview();
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {state === "FAILED" ? (
          <Button type="button" size="sm" disabled={pending} onClick={() => run(() => retryImportFileAction(fileId))}>
            {t("retry")}
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => run(() => skipImportFileAction(fileId))}
        >
          {t("skip")}
        </Button>
      </div>
      {failure ? <Callout tone="danger">{t(failure)}</Callout> : null}
    </div>
  );
}

/** BR-15 "Importer les baux prêts": creates a lease for each ready file of the batch. */
export function ImportReadyButton({ batchId, ready }: { batchId: string; ready: number }) {
  const t = useTranslations("imports.leases");
  const { pending, failure, run } = useReview();
  return (
    <div className="grid gap-2">
      <div>
        <Button
          type="button"
          disabled={pending || ready === 0}
          onClick={() => run(() => importReadyLeasesAction(batchId))}
        >
          {t("importReady", { count: ready })}
        </Button>
      </div>
      {failure ? <Callout tone="danger">{t(failure)}</Callout> : null}
    </div>
  );
}

/**
 * BR-22 "Inviter les locataires": once leases of the batch are confirmed SIGNED, their tenants who have not joined get
 * an invitation. The import itself never sends one; a lease still RECORDED is left out.
 */
export function InviteTenantsButton({ batchId, confirmed }: { batchId: string; confirmed: number }) {
  const t = useTranslations("imports.leases");
  const [pending, start] = useTransition();
  const [sent, setSent] = useState<{ count: number } | null>(null);
  const [failure, setFailure] = useState<ReturnType<typeof reviewFailureKey>>();
  if (confirmed === 0) return null;
  return (
    <div className="grid gap-2 text-sm">
      <p className="text-muted-foreground">{t("invite.hint", { count: confirmed })}</p>
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() =>
            start(async () => {
              let outcome: ReviewOutcome<{ sent: number }>;
              try {
                outcome = await inviteImportedTenantsAction(batchId);
              } catch {
                outcome = { status: "refused", reason: undefined, message: undefined };
              }
              if (outcome.status === "done") {
                setFailure(undefined);
                setSent({ count: outcome.value.sent });
              } else {
                setSent(null);
                setFailure(reviewFailureKey(outcome));
              }
            })
          }
        >
          {t("invite.button")}
        </Button>
      </div>
      {sent ? <SuccessToast message={t("invite.sent", { count: sent.count })} of={sent} /> : null}
      {failure ? <Callout tone="danger">{t(failure)}</Callout> : null}
    </div>
  );
}

/**
 * FR-PORT-03 BR-9: the landlord of this file also signed another file of the batch at another address. Nothing joins
 * until the landlord answers: "Oui" puts both leases in one building, each its own unit; "Non" keeps two buildings.
 */
export function SameBuildingAnswer({ fileId, answer }: { fileId: string; answer: string | null | undefined }) {
  const t = useTranslations("imports.leases.sameBuilding");
  const { pending, failure, run } = useReview();
  const tFailure = useTranslations("imports.leases");
  return (
    <div className="mt-2 grid gap-2" data-testid="same-building">
      <div className="flex flex-wrap gap-2">
        {(["yes", "no"] as const).map((choice) => (
          <Button
            key={choice}
            type="button"
            size="sm"
            variant={answer === choice ? "default" : "outline"}
            aria-pressed={answer === choice}
            disabled={pending}
            onClick={() => run(() => changeExtractedFieldAction(fileId, { path: "same_building", value: choice }))}
          >
            {t(choice)}
          </Button>
        ))}
      </div>
      {answer === "yes" || answer === "no" ? (
        <p className="text-muted-foreground text-sm">{t(answer === "yes" ? "yesDone" : "noDone")}</p>
      ) : null}
      {failure ? <p className="text-destructive text-sm">{tFailure(failure)}</p> : null}
    </div>
  );
}
