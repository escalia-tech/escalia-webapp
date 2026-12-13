"use client";

import { type FormEvent, useEffect, useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import type { LeaseMessage } from "@/features/leases/schemas/messages.schema";
import type { DocumentSummary } from "@/features/portfolio/schemas/documents.schema";

import type { EvidencePack } from "../schemas/arrears.schema";
import {
  evidencePackDownloadAction,
  evidencePackStatusAction,
  requestEvidencePackAction,
} from "../server/arrears.actions";

export function EvidencePackPanel({
  caseId,
  messages,
  messagesUnavailable,
  documents,
}: {
  caseId: string;
  messages: LeaseMessage[];
  messagesUnavailable: boolean;
  documents: DocumentSummary[];
}) {
  const t = useTranslations("payments.arrears.evidencePack");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [includeReceipts, setIncludeReceipts] = useState(true);
  const [selectedMessages, setSelectedMessages] = useState<string[]>([]);
  const [selectedDocuments, setSelectedDocuments] = useState<string[]>([]);
  const [pack, setPack] = useState<EvidencePack | null>(null);
  const [error, setError] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!pack || (pack.state !== "QUEUED" && pack.state !== "BUILDING")) return;
    const timer = window.setTimeout(() => {
      void evidencePackStatusAction(caseId, pack.requestId).then((updated) => {
        setPack(updated ?? { ...pack });
      });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [caseId, pack]);

  function toggleMessage(id: string) {
    setSelectedMessages((current) =>
      current.includes(id) ? current.filter((selected) => selected !== id) : [...current, id],
    );
  }

  function toggleDocument(id: string) {
    setSelectedDocuments((current) =>
      current.includes(id) ? current.filter((selected) => selected !== id) : [...current, id],
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(false);
    startTransition(async () => {
      try {
        const result = await requestEvidencePackAction(caseId, {
          periodStart: periodStart || undefined,
          periodEnd: periodEnd || undefined,
          includeReceipts,
          selectedMessageIds: selectedMessages,
          selectedDocumentIds: selectedDocuments,
        });
        if (result.status === "done") setPack(result.pack);
        else setError(true);
      } catch {
        setError(true);
      }
    });
  }

  async function download() {
    if (!pack?.documentId) return;
    setDownloading(true);
    try {
      const result = await evidencePackDownloadAction(pack.documentId);
      if (result.status === "link") window.location.assign(result.url);
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section className="border-border bg-card rounded-xl border p-4" aria-labelledby="evidence-pack-title">
      <h2 id="evidence-pack-title" className="text-lg font-semibold">
        {t("title")}
      </h2>
      <p className="text-muted-foreground mt-1 text-sm">{t("description")}</p>
      <form onSubmit={submit} className="mt-4 grid gap-4">
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="sr-only">{t("period")}</legend>
          <label className="grid gap-1 text-sm">
            {t("from")}
            <input
              type="date"
              value={periodStart}
              onChange={(event) => setPeriodStart(event.target.value)}
              className="border-input bg-background rounded-md border px-3 py-2"
            />
          </label>
          <label className="grid gap-1 text-sm">
            {t("through")}
            <input
              type="date"
              value={periodEnd}
              onChange={(event) => setPeriodEnd(event.target.value)}
              className="border-input bg-background rounded-md border px-3 py-2"
            />
          </label>
        </fieldset>
        <p className="text-muted-foreground text-sm">{t("periodHelp")}</p>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={includeReceipts}
            onChange={(event) => setIncludeReceipts(event.target.checked)}
          />
          {t("receipts")}
        </label>
        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">{t("messages", { count: selectedMessages.length })}</legend>
          <p className="text-muted-foreground text-sm">{t("privacy")}</p>
          <div className="border-border max-h-56 overflow-y-auto rounded-md border p-2">
            {messages.length === 0 ? (
              <p className="text-muted-foreground p-2 text-sm">
                {messagesUnavailable ? t("messagesUnavailable") : t("noMessages")}
              </p>
            ) : (
              <ul className="grid gap-1">
                {messages.map((message) => (
                  <li key={message.id}>
                    <label className="hover:bg-muted flex cursor-pointer items-start gap-2 rounded-md p-2">
                      <input
                        type="checkbox"
                        checked={selectedMessages.includes(message.id)}
                        disabled={!selectedMessages.includes(message.id) && selectedMessages.length >= 200}
                        onChange={() => toggleMessage(message.id)}
                        aria-label={`${t("includeMessage")} ${message.authorName}`}
                      />
                      <span className="min-w-0 text-sm">
                        <span className="font-medium">{message.authorName}</span>
                        <span className="text-muted-foreground ml-2">
                          {new Intl.DateTimeFormat("en-CA", {
                            dateStyle: "medium",
                            timeStyle: "short",
                            timeZone: "UTC",
                          }).format(new Date(message.createdAt))}
                        </span>
                        <span className="text-muted-foreground mt-1 block break-words">
                          {message.withdrawn ? t("withdrawn") : message.body}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </fieldset>
        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">{t("otherDocuments", { count: selectedDocuments.length })}</legend>
          <p className="text-muted-foreground text-sm">{t("documentsHelp")}</p>
          {documents.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("noDocuments")}</p>
          ) : (
            <ul className="grid gap-1">
              {documents.map((document) => (
                <li key={document.id}>
                  <label className="hover:bg-muted flex items-center gap-2 rounded-md p-2 text-sm">
                    <input
                      type="checkbox"
                      checked={selectedDocuments.includes(document.id)}
                      disabled={!selectedDocuments.includes(document.id) && selectedDocuments.length >= 50}
                      onChange={() => toggleDocument(document.id)}
                      aria-label={`${t("includeDocument")} ${document.title}`}
                    />
                    <span>{document.title}</span>
                    <span className="text-muted-foreground">{document.category}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <button
          type="submit"
          disabled={pending || pack?.state === "QUEUED" || pack?.state === "BUILDING"}
          className="bg-primary text-primary-foreground w-fit rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60"
        >
          {pending ? t("starting") : t("generate")}
        </button>
      </form>
      {error ? (
        <p role="alert" className="text-destructive mt-3 text-sm">
          {t("failed")}
        </p>
      ) : null}
      {pack ? (
        <div className="bg-muted mt-4 rounded-md p-3" aria-live="polite">
          <p className="text-sm font-medium">{t(`state.${pack.state}`)}</p>
          {pack.state === "READY" ? (
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
              <span>{t("readyDetails", { pages: pack.pageCount ?? 0, version: pack.version ?? 1 })}</span>
              <button
                type="button"
                onClick={download}
                disabled={downloading}
                className="border-border rounded-md border px-3 py-1.5 font-medium disabled:opacity-60"
              >
                {downloading ? t("opening") : t("open")}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
