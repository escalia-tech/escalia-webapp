"use client";

import { useId, useRef, useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { ConfirmAction } from "@/components/feedback/confirm-action";
import { LegalDisclaimer } from "@/components/legal/legal-disclaimer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Money } from "@/features/rent-payments/components/shared";
import { DrawingPad } from "@/features/signing/components/drawing-pad";
import { Link } from "@/i18n/navigation";

import type { BatchOutcome, ModificationNotice } from "../schemas/renewal-notices.schema";
import { prepareNoticesAction, sendNoticesAction, signNoticesAtOnceAction } from "../server/renewal-notices.actions";
import { invalidKey } from "./renewal-notice-panel";

/** A leased unit of the saved calculation that can take a notice. */
export interface BatchRow {
  leaseId: string;
  unitLabel: string;
  currentRentCents: number;
  proposedRentCents: number;
}

const dollars = (cents: number) => (cents / 100).toFixed(2);

/**
 * FR-REN-04 BR-4 on the building's calculator: the notices of one building, prepared from a saved calculation, signed
 * once (one name, one consent, one click; each notice keeps its own signature) and sent together.
 */
export function RenewalNoticeBatch({
  calculationId,
  rows,
  sendDate,
}: {
  calculationId: string;
  rows: BatchRow[];
  sendDate: string;
}) {
  const t = useTranslations("leases.renewalBatch");
  const tNotice = useTranslations("leases.renewalNotice");
  const id = useId();
  const [pending, run] = useTransition();
  const [notices, setNotices] = useState<ModificationNotice[]>([]);
  const [stage, setStage] = useState<"prepare" | "sign" | "send" | "done">("prepare");
  const [message, setMessage] = useState<string>();
  const [variation, setVariation] = useState(false);
  const [drawing, setDrawing] = useState("");
  const [read, setRead] = useState(false);
  const sendDateInput = useRef<HTMLInputElement>(null);
  const labelOf = new Map(rows.map((row) => [row.leaseId, row.unitLabel]));
  const ids = notices.map((one) => one.id);
  function setSendDate(value: string) {
    if (!sendDateInput.current) return;
    sendDateInput.current.value = value;
    sendDateInput.current.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function perform(action: () => Promise<BatchOutcome>, next: typeof stage) {
    setMessage(undefined);
    run(async () => {
      try {
        const outcome = await action();
        if (outcome.status === "done") {
          setNotices(outcome.notices);
          setStage(next);
        } else if (outcome.status === "invalid") {
          setMessage(tNotice(invalidKey(outcome.field)));
        } else {
          if (outcome.nameVariation) setVariation(true);
          setMessage(outcome.message ?? tNotice("error"));
        }
      } catch {
        setMessage(tNotice("error"));
      }
    });
  }

  if (rows.length === 0) return <p className="text-muted-foreground text-sm">{t("none")}</p>;

  return (
    <section className="grid gap-4 rounded-lg border p-4" aria-labelledby={`${id}-title`} data-testid="renewal-batch">
      <div className="grid gap-1">
        <h3 id={`${id}-title`} className="font-medium">
          {t("title")}
        </h3>
        <ol className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label={t("steps")}>
          {(["prepare", "sign", "send"] as const).map((step, index) => (
            <li
              key={step}
              aria-current={stage === step ? "step" : undefined}
              className={stage === step ? "text-foreground font-medium" : undefined}
            >
              {index + 1}. {t(`step.${step}`)}
            </li>
          ))}
        </ol>
      </div>

      {stage === "prepare" ? (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            perform(() => prepareNoticesAction(calculationId, form), "sign");
          }}
        >
          <fieldset disabled={pending} className="grid gap-3">
            <LegalDisclaimer variant="draft" />
            <p className="text-muted-foreground text-sm">{t("prepareHint")}</p>
            <div className="grid max-w-xs gap-1">
              <Label htmlFor={`${id}-date`}>{tNotice("targetSendDate")}</Label>
              <Input
                ref={sendDateInput}
                id={`${id}-date`}
                name="targetSendDate"
                type="date"
                defaultValue={sendDate}
                required
              />
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setSendDate(sendDate)}>
                  {t("useSuggestedDate")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const now = new Date();
                    setSendDate(
                      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
                    );
                  }}
                >
                  {t("useToday")}
                </Button>
              </div>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("include")}</TableHead>
                  <TableHead>{t("unit")}</TableHead>
                  <TableHead>{tNotice("currentRent")}</TableHead>
                  <TableHead>{tNotice("newRent")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.leaseId}>
                    <TableCell>
                      <input
                        type="checkbox"
                        name="lease"
                        value={row.leaseId}
                        defaultChecked
                        className="size-4"
                        aria-label={t("includeUnit", { unit: row.unitLabel })}
                      />
                    </TableCell>
                    <TableCell>{row.unitLabel}</TableCell>
                    <TableCell>
                      <Money cents={row.currentRentCents} />
                    </TableCell>
                    <TableCell>
                      <Input
                        name={`newRent.${row.leaseId}`}
                        inputMode="decimal"
                        defaultValue={dollars(row.proposedRentCents)}
                        aria-label={t("newRentOf", { unit: row.unitLabel })}
                        className="max-w-32"
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <label className="flex items-start gap-2 text-sm">
              <input className="mt-1 size-4" type="checkbox" name="acknowledgeLate" />
              <span>{tNotice("acknowledgeLate")}</span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input className="mt-1 size-4" type="checkbox" name="acknowledgeAboveCalculation" />
              <span>{tNotice("acknowledgeAbove")}</span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input className="mt-1 size-4" type="checkbox" name="acknowledgeDisclaimer" required />
              <span>{tNotice("acknowledgeDisclaimer")}</span>
            </label>
            <Button className="justify-self-start" pending={pending} type="submit">
              {t("prepare")}
            </Button>
          </fieldset>
        </form>
      ) : (
        <ul className="grid gap-2" aria-label={t("notices")}>
          {notices.map((notice) => (
            <li key={notice.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="font-medium">{notice.number}</span>
              <span>{labelOf.get(notice.leaseId) ?? ""}</span>
              <span>
                <Money cents={notice.currentRentCents} /> → <Money cents={notice.newRentCents} />
              </span>
              <Badge variant="outline">{tNotice(`state.${notice.state}`)}</Badge>
              {notice.windowStatus === "LATE_RENEWED_AS_IS" ? <Badge variant="destructive">{t("late")}</Badge> : null}
              <Link href={`/leases/${notice.leaseId}`} className="underline underline-offset-4">
                {t("openLease")}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {stage === "sign" ? (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            // Not a form action: React would clear the typed name when the core asks to confirm a variation.
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            form.set("drawing", drawing);
            perform(() => signNoticesAtOnceAction(ids, form), "send");
          }}
        >
          <fieldset disabled={pending} className="grid gap-3">
            <p className="text-muted-foreground text-sm">{t("signHint", { count: ids.length })}</p>
            <div className="grid max-w-md gap-1">
              <Label htmlFor={`${id}-name`}>{t("typedName")}</Label>
              <Input id={`${id}-name`} name="typedName" autoComplete="name" required minLength={2} maxLength={120} />
            </div>
            {variation ? (
              <label className="flex items-start gap-2 text-sm">
                <input className="mt-1 size-4" type="checkbox" name="confirmVariation" />
                <span>{t("confirmVariation")}</span>
              </label>
            ) : null}
            <div className="grid gap-1 text-sm">
              {t("drawing")}
              <DrawingPad onChange={setDrawing} />
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input
                className="mt-1 size-4"
                type="checkbox"
                name="consent"
                checked={read}
                onChange={(event) => setRead(event.target.checked)}
              />
              <span>{t("consent", { count: ids.length })}</span>
            </label>
            <Button className="justify-self-start" pending={pending} disabled={!read} type="submit">
              {t("signAll", { count: ids.length })}
            </Button>
          </fieldset>
        </form>
      ) : null}

      {stage === "send" ? (
        <div className="grid gap-3">
          <Callout tone="info">{t("sendHint")}</Callout>
          <ConfirmAction
            trigger={
              <Button className="justify-self-start" pending={pending} type="button">
                {t("sendAll", { count: ids.length })}
              </Button>
            }
            title={t("sendConfirmTitle", { count: ids.length })}
            description={
              <>
                <p>{t("sendHint")}</p>
                <p>{t("sendConfirmCount", { count: ids.length })}</p>
                <ul className="list-disc pl-5">
                  {notices.map((notice) => (
                    <li key={notice.id}>
                      {labelOf.get(notice.leaseId) ?? notice.number} —{" "}
                      {notice.recipients.map((recipient) => recipient.legalName).join(", ")}
                    </li>
                  ))}
                </ul>
              </>
            }
            confirmLabel={t("sendAll", { count: ids.length })}
            onConfirm={() => perform(() => sendNoticesAction(ids), "done")}
          />
        </div>
      ) : null}

      {stage === "done" ? (
        <Callout tone="success" role="status">
          {t("sent", { count: ids.length })}
        </Callout>
      ) : null}

      {message ? (
        <Callout tone="danger" role="alert">
          {message}
        </Callout>
      ) : null}
    </section>
  );
}
