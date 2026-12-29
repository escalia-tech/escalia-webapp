"use client";

import { type ReactNode, useEffect, useId, useRef, useState, useTransition } from "react";

import { useFormatter, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SelfHelpBlocked } from "@/components/feedback/self-help-blocked";
import { withUndo } from "@/components/feedback/undo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { TIME_ZONE } from "@/lib/format";

import { highlightMatches } from "../lib/highlight-match";
import { subscribeLiveThread } from "../lib/live-thread";
import {
  BODY_MAX,
  type LeaseMessage,
  type MessageOutcome,
  type MessageThread,
  messageProblem,
  REPORT_REASON_MAX,
} from "../schemas/messages.schema";
import {
  editMessageAction,
  exportMessagesAction,
  markMessagesReadAction,
  reportMessageAction,
  searchMessagesAction,
  sendMessageAction,
  uploadThreadAttachmentAction,
  withdrawMessageAction,
} from "../server/messages.actions";

function HighlightedBody({ body, query }: { body: string; query: string }) {
  let offset = 0;
  const parts = highlightMatches(body, query);
  return (
    <p className="whitespace-pre-wrap">
      {parts.map((part) => {
        const start = offset;
        offset += part.text.length;
        const key = `${start}-${part.match ? "match" : "text"}`;
        return part.match ? (
          <mark className="bg-primary/20 text-foreground rounded-sm px-0.5" key={key}>
            {part.text}
          </mark>
        ) : (
          <span key={key}>{part.text}</span>
        );
      })}
    </p>
  );
}

/** "Signaler" (FR-COM-01 BR-10): someone else's message goes to Escalia support; the author is not told. */
function ReportMessage({
  leaseId,
  message,
  tenant,
  threadId = false,
  onOutcome,
}: {
  leaseId: string;
  message: LeaseMessage;
  tenant: boolean;
  threadId?: boolean;
  onOutcome: (outcome: MessageOutcome) => void;
}) {
  const t = useTranslations("leases.messages");
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  if (message.reportedByMe) {
    return <span className="text-muted-foreground text-xs">{t("reported")}</span>;
  }
  if (!open) {
    return (
      <div>
        <Button type="button" size="xs" variant="ghost" onClick={() => setOpen(true)}>
          {t("report")}
        </Button>
      </div>
    );
  }
  return (
    <form
      className="grid gap-2 rounded-md border p-2"
      aria-labelledby={`${id}-title`}
      action={(data) =>
        start(async () => {
          const outcome = await reportMessageAction(leaseId, message.id, tenant, data, threadId);
          onOutcome(outcome);
          if (outcome.status === "done") setOpen(false);
        })
      }
    >
      <p id={`${id}-title`} className="text-sm font-medium">
        {t("reportTitle")}
      </p>
      <p className="text-muted-foreground text-xs">{t("reportHint")}</p>
      <label htmlFor={`${id}-reason`} className="text-xs">
        {t("reportReason")}
      </label>
      <Textarea id={`${id}-reason`} name="reason" maxLength={REPORT_REASON_MAX} rows={2} />
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="destructive" pending={pending}>
          {t("reportSend")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}

function Bubble({
  leaseId,
  message,
  tenant,
  threadId,
  searchQuery,
  onOutcome,
}: {
  leaseId: string;
  message: LeaseMessage;
  tenant: boolean;
  threadId: boolean;
  searchQuery: string;
  onOutcome: (outcome: MessageOutcome) => void;
}) {
  const t = useTranslations("leases.messages");
  const tCommon = useTranslations("common.confirm");
  const format = useFormatter();
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const when = format.dateTime(new Date(message.createdAt), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: TIME_ZONE,
  });
  let content: ReactNode;
  if (message.withdrawn) {
    content = <p className="text-muted-foreground italic">{t("withdrawn")}</p>;
  } else if (editing) {
    content = (
      <form
        className="grid gap-2"
        action={(data) =>
          start(async () => {
            const outcome = await editMessageAction(leaseId, message.id, tenant, data, threadId);
            onOutcome(outcome);
            if (outcome.status === "done") setEditing(false);
          })
        }
      >
        <Textarea name="body" defaultValue={message.body ?? ""} maxLength={BODY_MAX} required rows={3} />
        <div className="flex gap-2">
          <Button type="submit" size="sm" pending={pending}>
            {t("save")}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
            {t("cancel")}
          </Button>
        </div>
      </form>
    );
  } else {
    content = searchQuery ? (
      <HighlightedBody body={message.body ?? ""} query={searchQuery} />
    ) : (
      <p className="whitespace-pre-wrap">{message.body}</p>
    );
  }
  return (
    <li
      className={`grid max-w-xl gap-1 rounded-md border p-3 text-sm ${message.mine ? "bg-muted ml-auto" : ""}`}
      data-testid="lease-message"
    >
      <div className="text-muted-foreground flex flex-wrap justify-between gap-2 text-xs">
        <span>{message.mine ? t("you") : message.authorName}</span>
        <span>{when}</span>
      </div>
      {content}
      {message.attachments?.length ? (
        <ul className="grid gap-1" aria-label={t("attachments")}>
          {message.attachments.map((attachment) => (
            <li key={attachment.documentId}>
              <a href={attachment.downloadUrl} target="_blank" rel="noopener noreferrer" className="underline">
                {t("attachmentOpen")}: {attachment.name}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {message.editedAt && !message.withdrawn ? (
        <span className="text-muted-foreground text-xs">{t("edited")}</span>
      ) : null}
      {message.mine && message.readBy.length > 0 ? (
        <span className="text-muted-foreground text-xs">
          {t("readBy", { names: message.readBy.map((one) => one.name).join(", ") })}
        </span>
      ) : null}
      {message.mine ? null : (
        <ReportMessage leaseId={leaseId} message={message} tenant={tenant} threadId={threadId} onOutcome={onOutcome} />
      )}
      {message.editable && !editing ? (
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>
            {t("edit")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() =>
              withUndo(t("withdrawing"), tCommon("undo"), () =>
                start(async () => onOutcome(await withdrawMessageAction(leaseId, message.id, tenant, threadId))),
              )
            }
          >
            {t("withdraw")}
          </Button>
        </div>
      ) : null}
    </li>
  );
}

/** "Exporter en PDF" (FR-COM-01 AC-9): the thread as a PDF/A kept in the documents, opened from a short-lived link. */
function ExportThread({
  leaseId,
  tenant,
  threadId = false,
  onProblem,
}: {
  leaseId: string;
  tenant: boolean;
  threadId?: boolean;
  onProblem: (problem: string | undefined) => void;
}) {
  const t = useTranslations("leases.messages");
  const [pending, start] = useTransition();
  const [url, setUrl] = useState<string>();
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          pending={pending}
          onClick={() =>
            start(async () => {
              const outcome = await exportMessagesAction(leaseId, tenant, threadId);
              setUrl(outcome.status === "link" ? outcome.url : undefined);
              if (outcome.status === "download") {
                const url = URL.createObjectURL(new Blob([new Uint8Array(outcome.bytes)], { type: "application/pdf" }));
                const link = document.createElement("a");
                link.href = url;
                link.download = outcome.filename;
                link.click();
                URL.revokeObjectURL(url);
              }
              onProblem(messageProblem(outcome));
            })
          }
        >
          {pending ? t("exporting") : t("export")}
        </Button>
        <span className="text-muted-foreground text-xs">{t("exportHint")}</span>
      </div>
      {url ? (
        <Callout tone="success">
          {t("exported")}{" "}
          <a href={url} target="_blank" rel="noopener noreferrer" className="underline">
            {t("openExport")}
          </a>
        </Callout>
      ) : null}
    </div>
  );
}

/**
 * FR-COM-01: "Messages", the thread of a lease between its landlords and its tenants, a card of the lease for the
 * landlord and of the tenant's lease for a tenant. Opening it marks what was received as read.
 */
export function MessagesPanel({
  leaseId,
  thread,
  tenant = false,
  threadId = false,
}: {
  leaseId: string;
  thread: MessageThread | null;
  tenant?: boolean;
  threadId?: boolean;
}) {
  const t = useTranslations("leases.messages");
  const id = useId();
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  // Optimistic: the message shows at once while it is sent; it goes if the server refuses it.
  const [optimistic, setOptimistic] = useState<string>();
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchedThread, setSearchedThread] = useState<MessageThread>();
  const [searchError, setSearchError] = useState(false);
  const [searchPending, startSearch] = useTransition();
  const [clientReady, setClientReady] = useState(false);
  const displayed = searchQuery && searchedThread ? searchedThread : thread;
  const displayedQuery = searchedThread ? searchQuery : "";
  const unread = thread?.unreadCount ?? 0;
  const router = useRouter();
  // BR-12: a new message, an edit or a read receipt shows within a second, without reloading the page.
  useEffect(() => {
    setClientReady(true);
    return subscribeLiveThread({ leaseId, onChange: () => router.refresh() });
  }, [leaseId, router]);
  useEffect(() => {
    if (unread > 0) void markMessagesReadAction(leaseId, tenant, threadId);
  }, [unread, leaseId, tenant, threadId]);
  return (
    <Card className="max-w-3xl" data-testid="messages-panel" data-client-ready={clientReady}>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t(tenant ? "tenantDescription" : "description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {thread === null ? <Callout tone="warning">{t("unavailable")}</Callout> : null}
        {problem === "selfHelp" ? <SelfHelpBlocked /> : null}
        {problem && problem !== "selfHelp" ? (
          <Callout tone="danger">{t(`problems.${problem}` as never)}</Callout>
        ) : null}
        {thread ? (
          <>
            <form
              className="grid gap-2 sm:grid-cols-[1fr_auto_auto]"
              onSubmit={(event) => {
                event.preventDefault();
                const query = searchInput.trim();
                if (query.length > 200) return;
                if (!query) {
                  setSearchQuery("");
                  setSearchedThread(undefined);
                  setSearchError(false);
                  return;
                }
                setSearchQuery(query);
                setSearchedThread(undefined);
                setSearchError(false);
                startSearch(async () => {
                  const result = await searchMessagesAction(leaseId, tenant, query, threadId);
                  setSearchedThread(result ?? undefined);
                  setSearchError(result === null);
                });
              }}
            >
              <label className="sr-only" htmlFor={`${id}-search`}>
                {t("searchLabel")}
              </label>
              <Input
                id={`${id}-search`}
                maxLength={200}
                onChange={(event) => setSearchInput(event.currentTarget.value)}
                placeholder={t("searchLabel")}
                value={searchInput}
              />
              <Button type="submit" variant="outline" pending={searchPending}>
                {t("search")}
              </Button>
              {searchQuery ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSearchInput("");
                    setSearchQuery("");
                    setSearchedThread(undefined);
                    setSearchError(false);
                  }}
                >
                  {t("clearSearch")}
                </Button>
              ) : null}
            </form>
            {searchError ? <Callout tone="warning">{t("searchUnavailable")}</Callout> : null}
            <ExportThread leaseId={leaseId} tenant={tenant} threadId={threadId} onProblem={setProblem} />
            <div aria-live="polite" aria-busy={searchPending}>
              {displayed?.messages.length === 0 ? (
                <p className="text-muted-foreground text-sm" role="status" data-testid="thread-search-empty">
                  {searchQuery ? t("searchEmpty") : t("empty")}
                </p>
              ) : (
                <ul className="grid gap-2">
                  {displayed?.messages.map((message) => (
                    <Bubble
                      key={message.id}
                      leaseId={leaseId}
                      threadId={threadId}
                      message={message}
                      tenant={tenant}
                      searchQuery={displayedQuery}
                      onOutcome={(next) => setProblem(messageProblem(next))}
                    />
                  ))}
                </ul>
              )}
            </div>
            {optimistic ? (
              <p className="bg-primary/10 ml-auto max-w-[80%] rounded-lg p-3 text-sm whitespace-pre-wrap opacity-70">
                {optimistic}
                <span className="text-muted-foreground mt-1 block text-xs">{t("sending")}</span>
              </p>
            ) : null}
            {thread.readOnly ? (
              <Callout tone="info">{t("readOnly")}</Callout>
            ) : (
              <form
                ref={formRef}
                className="grid gap-2"
                action={(data) => {
                  const body = String(data.get("body") ?? "").trim();
                  const files = selectedFiles;
                  if (files.length > 5) {
                    setProblem("attachments");
                    return;
                  }
                  if (body) setOptimistic(body);
                  start(async () => {
                    setUploadedFiles(0);
                    const draft = new FormData();
                    draft.set("body", body);
                    for (const [index, file] of files.entries()) {
                      const upload = new FormData();
                      upload.set("file", file, file.name);
                      const attachment = await uploadThreadAttachmentAction(
                        thread?.threadId ?? leaseId,
                        tenant,
                        upload,
                      );
                      if (!attachment) {
                        setOptimistic(undefined);
                        setProblem("attachments");
                        setUploadedFiles(0);
                        return;
                      }
                      draft.append("attachmentDocumentIds", attachment.documentId);
                      setUploadedFiles(index + 1);
                    }
                    const outcome = await sendMessageAction(leaseId, tenant, draft, threadId);
                    setOptimistic(undefined);
                    setProblem(messageProblem(outcome));
                    if (outcome.status === "done") {
                      formRef.current?.reset();
                      setSelectedFiles([]);
                      setUploadedFiles(0);
                    }
                  });
                }}
              >
                <label htmlFor={`${id}-body`} className="text-sm">
                  {t("write")}
                </label>
                <Textarea id={`${id}-body`} name="body" maxLength={BODY_MAX} required rows={3} />
                {thread?.threadId ? (
                  <div className="grid gap-1">
                    <label htmlFor={`${id}-attachments`} className="text-sm">
                      {t("attachments")}
                    </label>
                    <Input
                      id={`${id}-attachments`}
                      name="attachments"
                      type="file"
                      multiple
                      accept="application/pdf,image/jpeg,image/png"
                      onChange={(event) => {
                        const files = Array.from(event.currentTarget.files ?? []);
                        if (files.length > 5) {
                          setProblem("attachments");
                          setSelectedFiles([]);
                          return;
                        }
                        setSelectedFiles(files);
                        setProblem(undefined);
                      }}
                    />
                    {selectedFiles.length > 0 ? (
                      <ul className="flex flex-wrap gap-2" aria-label={t("attachments")}>
                        {selectedFiles.map((file, index) => (
                          <li
                            className="bg-muted flex items-center gap-2 rounded-md px-2 py-1 text-xs"
                            key={`${file.name}-${file.lastModified}-${file.size}`}
                          >
                            <span className="max-w-56 truncate">{file.name}</span>
                            <Button
                              type="button"
                              size="xs"
                              variant="ghost"
                              aria-label={`${t("attachmentRemove")} ${file.name}`}
                              onClick={() =>
                                setSelectedFiles((previous) => previous.filter((_, position) => position !== index))
                              }
                            >
                              ×
                            </Button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {pending && selectedFiles.length > 0 ? (
                      <p aria-live="polite" className="text-muted-foreground text-xs">
                        {t("attachmentPending", { done: uploadedFiles, total: selectedFiles.length })}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                <div>
                  <Button type="submit" pending={pending}>
                    {t("send")}
                  </Button>
                </div>
              </form>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
