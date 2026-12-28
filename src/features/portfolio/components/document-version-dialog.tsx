"use client";

import { useActionState, useEffect, useId, useState } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SuccessToast } from "@/components/feedback/success-toast";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { DocumentSummary } from "../schemas/documents.schema";
import {
  addVersionAction,
  confirmDirectUploadAction,
  directUploadStateAction,
  openDirectVersionAction,
} from "../server/documents.actions";
import { sendDirect, type UploadState } from "./direct-upload";

/** Signed copies never change, and a destroyed file has nothing left to replace (FR-DOC-01 BR-5, BR-8). */
export function takesNewVersion(document: DocumentSummary) {
  return document.origin !== "SIGNED" && !document.contentDestroyed;
}

/** M2: the file goes straight to Tisseria Media when the vault keeps its files there, else through the usual form. */
async function send(documentId: string, form: FormData, checking: () => void): Promise<UploadState> {
  const file = form.get("file");
  if (file instanceof File && file.size > 0) {
    const sent = await sendDirect(file, {
      open: (sha256) =>
        openDirectVersionAction(documentId, {
          fileName: file.name,
          contentType: file.type,
          sizeBytes: file.size,
          sha256,
        }),
      confirm: confirmDirectUploadAction,
      state: directUploadStateAction,
      put: (url, init) => fetch(url, init),
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      checking,
    });
    if (sent !== "fallback") return sent;
  }
  return addVersionAction(documentId, form);
}

/**
 * FR-DOC-01: replaces a document's file with a new version from its row. The title, category and sharing stay the
 * document's; earlier versions stay in the vault.
 */
export function NewVersionButton({ document }: { document: DocumentSummary }) {
  const t = useTranslations("documents");
  const fileId = useId();
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const next = document.currentVersion + 1;
  // The version this dialog sent: the list refreshes once it is filed, and the row's own number moves on.
  const [sent, setSent] = useState(next);
  const [state, action, pending] = useActionState<UploadState, FormData>(async (_previous, form) => {
    setSent(next);
    try {
      return await send(document.id, form, () => setChecking(true));
    } finally {
      setChecking(false);
    }
  }, undefined);
  const done = state?.status === "done";
  useEffect(() => {
    if (done) setOpen(false);
  }, [done]);
  return (
    <>
      {done ? <SuccessToast message={t("version.done", { next: sent })} of={state} /> : null}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={t("version.actionLabel", { title: document.title })}
        onClick={() => setOpen(true)}
      >
        {t("version.action")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("version.title")}</DialogTitle>
            <DialogDescription>
              {t("version.description", { title: document.title, current: document.currentVersion, next })}
            </DialogDescription>
          </DialogHeader>
          <form action={action} className="grid gap-3">
            <div aria-live="polite">
              {checking ? (
                <p className="text-muted-foreground text-sm">{t("upload.checking")}</p>
              ) : (
                <Problem state={state} next={sent} />
              )}
            </div>
            <label htmlFor={fileId} className="grid gap-1 text-sm">
              {t("upload.file")}
              <input id={fileId} type="file" name="file" required accept="application/pdf,image/jpeg,image/png" />
            </label>
            <p className="text-muted-foreground text-xs">{t("upload.hint")}</p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {t("version.cancel")}
              </Button>
              <Button type="submit" pending={pending}>
                {t("version.submit", { next })}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Problem({ state, next }: { state: UploadState; next: number }) {
  const t = useTranslations("documents");
  if (state === undefined || state.status === "done" || state.status === "link") return null;
  if (state.status === "late") return <Callout tone="info">{t("version.late", { next })}</Callout>;
  if (state.status === "invalid") return <FormAlert of={state}>{t(`invalid.${state.reason ?? "file"}`)}</FormAlert>;
  return <FormAlert of={state}>{state.message ?? t("refused")}</FormAlert>;
}
