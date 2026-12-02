"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";

import {
  type BatchRefusalKey,
  type FileState,
  type LeaseFileReason,
  MAX_LEASE_FILES,
} from "../schemas/lease-batches.schema";
import { openLeaseBatchAction, sendLeaseFileAction } from "../server/lease-batches.actions";
import type { SendOutcome } from "../server/lease-batches.service";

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
