"use client";

import { useId, useRef, useState, useTransition } from "react";

import { useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatPropertyInstant } from "@/lib/dates";

import {
  ADDRESS_LINE_MAX,
  ADDRESS_LINES,
  BODY_MAX,
  type LetterList,
  type LetterOutcome,
  letterProblem,
  SUBJECT_MAX,
} from "../schemas/lease-letters.schema";
import type { Lease } from "../schemas/leases.schema";
import { sendLetterAction } from "../server/lease-letters.actions";

/** The people who can receive a free letter: the tenants and the guarantors (FR-DOC-03 BR-8). */
function recipientsOf(lease: Lease) {
  return lease.parties.filter((one) => one.role === "TENANT" || one.role === "GUARANTOR");
}

function Composer({
  lease,
  senderAddress,
  onOutcome,
  onClose,
}: {
  lease: Lease;
  senderAddress: string[];
  onOutcome: (outcome: LetterOutcome) => void;
  onClose: () => void;
}) {
  const t = useTranslations("leases.letters");
  const [pending, start] = useTransition();
  const [preview, setPreview] = useState<string>();
  const [previewFailed, setPreviewFailed] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const recipients = recipientsOf(lease);

  async function showPreview() {
    if (!form.current) return;
    setPreviewFailed(false);
    const response = await fetch(`/api/bff/leases/letters/preview?leaseId=${lease.id}`, {
      method: "POST",
      body: new FormData(form.current),
    });
    if (!response.ok) {
      setPreviewFailed(true);
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(await response.blob()));
  }

  return (
    <form
      ref={form}
      className="grid gap-3 rounded-md border p-3"
      action={(data) =>
        start(async () => {
          const outcome = await sendLetterAction(lease.id, data);
          onOutcome(outcome);
          if (outcome.status === "done") onClose();
        })
      }
    >
      <h3 className="font-medium">{t("compose.title")}</h3>
      <fieldset className="grid gap-1 text-sm">
        <legend className="mb-1">{t("compose.recipients")}</legend>
        {recipients.map((one) => (
          <label key={one.personId} className="flex items-center gap-2">
            <input type="checkbox" name="recipient" value={one.personId} defaultChecked={one.role === "TENANT"} />
            {one.legalName} <span className="text-muted-foreground">({t(`roles.${one.role}` as never)})</span>
          </label>
        ))}
      </fieldset>
      <label htmlFor={`${id}-subject`} className="grid gap-1 text-sm">
        {t("compose.subject")}
        <Input id={`${id}-subject`} name="subject" maxLength={SUBJECT_MAX} required />
      </label>
      <label htmlFor={`${id}-body`} className="grid gap-1 text-sm">
        {t("compose.body")}
        <textarea
          id={`${id}-body`}
          name="body"
          rows={8}
          maxLength={BODY_MAX}
          required
          className="border-input bg-background rounded-md border p-2 text-sm"
        />
      </label>
      <label htmlFor={`${id}-sender`} className="grid gap-1 text-sm">
        {t("compose.senderAddress")}
        <textarea
          id={`${id}-sender`}
          name="senderAddress"
          rows={ADDRESS_LINES - 1}
          maxLength={ADDRESS_LINES * (ADDRESS_LINE_MAX + 1)}
          defaultValue={senderAddress.join("\n")}
          aria-describedby={`${id}-sender-hint`}
          className="border-input bg-background rounded-md border p-2 text-sm"
        />
        <span id={`${id}-sender-hint`} className="text-muted-foreground text-xs">
          {t("compose.senderAddressHint")}
        </span>
      </label>
      <Callout tone="info">{t("compose.notice")}</Callout>
      {previewFailed ? <Callout tone="danger">{t("problems.preview")}</Callout> : null}
      {preview ? (
        <iframe src={preview} title={t("compose.previewTitle")} className="h-96 w-full rounded-md border" />
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => void showPreview()}>
          {t("compose.preview")}
        </Button>
        <Button type="submit" disabled={pending}>
          {t("compose.send")}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t("compose.close")}
        </Button>
      </div>
    </form>
  );
}

/** FR-DOC-03 BR-8: "Écrire une lettre" is an action of the lease, with the letters already sent below it. */
export function LeaseLettersPanel({ lease, letters }: { lease: Lease; letters: LetterList | null }) {
  const t = useTranslations("leases.letters");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string>();
  const names = new Map(lease.parties.map((one) => [one.personId, one.legalName]));
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        {letters === null ? <Callout tone="warning">{t("unavailable")}</Callout> : null}
        {problem ? <Callout tone="danger">{t(`problems.${problem}` as never)}</Callout> : null}
        {letters?.letters.length === 0 ? <p className="text-muted-foreground">{t("empty")}</p> : null}
        <ul className="grid gap-2">
          {letters?.letters.map((one) => (
            <li key={one.id} className="rounded-md border p-3" data-testid="lease-letter">
              <strong>{one.subject}</strong>
              <p className="text-muted-foreground text-xs">
                {formatPropertyInstant(one.sentAt, locale)} ·{" "}
                {one.recipientIds.map((who) => names.get(who) ?? "").join(", ")}
              </p>
            </li>
          ))}
        </ul>
        {open ? (
          <Composer
            lease={lease}
            senderAddress={letters?.defaultSenderAddress ?? []}
            onOutcome={(next) => setProblem(letterProblem(next))}
            onClose={() => setOpen(false)}
          />
        ) : (
          <div>
            <Button type="button" variant="outline" onClick={() => setOpen(true)}>
              {t("write")}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
