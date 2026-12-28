"use client";

import { useActionState, useState, useTransition } from "react";

import { useFormatter, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { ConfirmAction } from "@/components/feedback/confirm-action";
import { SuccessToast } from "@/components/feedback/success-toast";
import { FormAlert } from "@/components/forms/form-alert";
import { useKeptForm } from "@/components/forms/kept-form";
import { Can } from "@/components/layout/nav-audience";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { CATEGORIES, type DocumentSummary, type DocumentsPage } from "../schemas/documents.schema";
import {
  confirmDirectUploadAction,
  type DocumentFormState,
  directUploadStateAction,
  downloadAction,
  liftHoldAction,
  openDirectUploadAction,
  placeHoldAction,
  uploadDocumentAction,
} from "../server/documents.actions";
import { sendDirect, type UploadState } from "./direct-upload";
import { NewVersionButton, takesNewVersion } from "./document-version-dialog";

const megabytes = (bytes: number) => Math.max(1, Math.round(bytes / (1024 * 1024)));

function Outcome({ state }: { state: UploadState }) {
  const t = useTranslations("documents");
  if (state === undefined) return null;
  if (state.status === "late") return <Callout tone="info">{t("upload.late")}</Callout>;
  if (state.status === "done") return <SuccessToast message={t("done")} of={state} />;
  if (state.status === "invalid") return <FormAlert of={state}>{t(`invalid.${state.reason ?? "file"}`)}</FormAlert>;
  if (state.status === "refused") return <FormAlert of={state}>{state.message ?? t("refused")}</FormAlert>;
  return null;
}

/** M2: the file goes straight to Tisseria Media when the vault keeps its files there, else through the usual form. */
async function send(page: DocumentsPage, previous: UploadState, form: FormData, checking: () => void) {
  const file = form.get("file");
  const category = form.get("category");
  const title = form.get("title");
  if (file instanceof File && file.size > 0 && typeof category === "string") {
    const sent = await sendDirect(file, {
      open: (sha256) =>
        openDirectUploadAction(page.subjectType, page.subjectId, {
          category,
          title: typeof title === "string" ? title : undefined,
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
  return uploadDocumentAction(
    page.subjectType,
    page.subjectId,
    previous?.status === "late" ? undefined : previous,
    form,
  );
}

function UploadForm({ page }: { page: DocumentsPage }) {
  const t = useTranslations("documents");
  const [checking, setChecking] = useState(false);
  const [state, action, pending] = useActionState<UploadState, FormData>(async (previous, form) => {
    try {
      return await send(page, previous, form, () => setChecking(true));
    } finally {
      setChecking(false);
    }
  }, undefined);
  const kept = useKeptForm(action, state, (value) => value?.status === "done");
  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-3">
      <div aria-live="polite">
        {checking ? <p className="text-muted-foreground text-sm">{t("upload.checking")}</p> : <Outcome state={state} />}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-sm">
          {t("upload.file")}
          <input type="file" name="file" required accept="application/pdf,image/jpeg,image/png" />
        </label>
        <label className="grid gap-1 text-sm">
          {t("upload.category")}
          <select
            name="category"
            defaultValue="OTHER"
            className="border-input h-(--control-height) rounded-md border bg-transparent px-2"
          >
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {t(`categories.${category}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          {t("upload.title")}
          <input
            name="title"
            maxLength={120}
            className="border-input h-(--control-height) rounded-md border bg-transparent px-2"
          />
        </label>
      </div>
      <p className="text-muted-foreground text-xs">{t("upload.hint")}</p>
      <div>
        <Button type="submit" pending={pending}>
          {t("upload.submit")}
        </Button>
      </div>
    </form>
  );
}

function Row({ document }: { document: DocumentSummary }) {
  const t = useTranslations("documents");
  const format = useFormatter();
  const [pending, start] = useTransition();
  const download = () =>
    start(async () => {
      const outcome = await downloadAction(document.id);
      if (outcome.status === "link") window.location.assign(outcome.url);
    });
  return (
    <TableRow>
      <TableCell className="font-medium">
        {document.title}
        {document.onLegalHold ? (
          <Badge variant="secondary" className="ml-2">
            {t("holdBadge")}
          </Badge>
        ) : null}
        {document.contentDestroyed ? (
          <Badge variant="outline" className="ml-2">
            {t("removed")}
          </Badge>
        ) : null}
      </TableCell>
      <TableCell>{t(`categories.${document.category}`)}</TableCell>
      <TableCell className="tabular-nums">v{document.currentVersion}</TableCell>
      <TableCell>{format.dateTime(new Date(document.createdAt), { dateStyle: "medium" })}</TableCell>
      <TableCell className="text-right">
        <div className="flex flex-wrap justify-end gap-2">
          {takesNewVersion(document) ? (
            <Can flag="canUploadDocuments">
              <NewVersionButton document={document} />
            </Can>
          ) : null}
          {document.contentDestroyed ? null : (
            <Button type="button" variant="outline" size="sm" disabled={pending} onClick={download}>
              {t("download")}
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

function Holds({ page }: { page: DocumentsPage }) {
  const t = useTranslations("documents");
  const format = useFormatter();
  const [state, action, pending] = useActionState<DocumentFormState, FormData>(
    placeHoldAction.bind(null, page.subjectType, page.subjectId),
    undefined,
  );
  const kept = useKeptForm(action, state, (value) => value?.status === "done");
  const [lifting, start] = useTransition();
  const active = page.holds.filter((hold) => !hold.liftedAt);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("holds.title")}</CardTitle>
        <CardDescription>{t("holds.description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {active.length === 0 ? <p className="text-muted-foreground text-sm">{t("holds.none")}</p> : null}
        <ul className="grid gap-2">
          {active.map((hold) => (
            <li key={hold.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                {hold.reason} ·{" "}
                {t("holds.until", { date: format.dateTime(new Date(hold.expiresOn), { dateStyle: "medium" }) })}
              </span>
              <ConfirmAction
                trigger={
                  <Button type="button" variant="outline" size="sm" disabled={lifting}>
                    {t("holds.lift")}
                  </Button>
                }
                title={t("holds.liftConfirm.title")}
                description={t("holds.liftConfirm.description", { reason: hold.reason })}
                confirmLabel={t("holds.lift")}
                destructive
                onConfirm={() => start(async () => void (await liftHoldAction(hold.id)))}
              />
            </li>
          ))}
        </ul>
        <form ref={kept.ref} onSubmit={kept.onSubmit} className="grid gap-2">
          <div aria-live="polite">
            <Outcome state={state} />
          </div>
          <label className="grid gap-1 text-sm">
            {t("holds.reason")}
            <input
              name="reason"
              required
              maxLength={300}
              className="border-input h-(--control-height) rounded-md border bg-transparent px-2"
            />
          </label>
          <div>
            <Button type="submit" variant="outline" pending={pending}>
              {t("holds.place")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/** The documents of a building or a unit: list, upload, download, and legal holds (FR-DOC-01). */
export function DocumentsPanel({ page }: { page: DocumentsPage }) {
  const t = useTranslations("documents");
  return (
    <div className="grid gap-5">
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
          <CardDescription>
            {t("usage", { used: megabytes(page.usage.usedBytes), quota: megabytes(page.usage.quotaBytes) })}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {page.usage.warning ? <Callout tone="warning">{t("quotaWarning")}</Callout> : null}
          {page.items.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("empty")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.title")}</TableHead>
                  <TableHead>{t("columns.category")}</TableHead>
                  <TableHead>{t("columns.version")}</TableHead>
                  <TableHead>{t("columns.added")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.items.map((document) => (
                  <Row key={document.id} document={document} />
                ))}
              </TableBody>
            </Table>
          )}
          <Can flag="canUploadDocuments">
            <UploadForm page={page} />
          </Can>
        </CardContent>
      </Card>
      <Holds page={page} />
    </div>
  );
}
