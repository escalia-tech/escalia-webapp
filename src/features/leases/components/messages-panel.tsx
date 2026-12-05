"use client";

import { type ReactNode, useEffect, useId, useState, useTransition } from "react";

import { useFormatter, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { SelfHelpBlocked } from "@/components/feedback/self-help-blocked";
import { withUndo } from "@/components/feedback/undo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

import {
  BODY_MAX,
  type LeaseMessage,
  type MessageOutcome,
  type MessageThread,
  messageProblem,
} from "../schemas/messages.schema";
import {
  editMessageAction,
  markMessagesReadAction,
  sendMessageAction,
  withdrawMessageAction,
} from "../server/messages.actions";

function Bubble({
  leaseId,
  message,
  tenant,
  onOutcome,
}: {
  leaseId: string;
  message: LeaseMessage;
  tenant: boolean;
  onOutcome: (outcome: MessageOutcome) => void;
}) {
  const t = useTranslations("leases.messages");
  const tCommon = useTranslations("common.confirm");
  const format = useFormatter();
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const when = format.dateTime(new Date(message.createdAt), { dateStyle: "medium", timeStyle: "short" });
  let content: ReactNode;
  if (message.withdrawn) {
    content = <p className="text-muted-foreground italic">{t("withdrawn")}</p>;
  } else if (editing) {
    content = (
      <form
        className="grid gap-2"
        action={(data) =>
          start(async () => {
            const outcome = await editMessageAction(leaseId, message.id, tenant, data);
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
    content = <p className="whitespace-pre-wrap">{message.body}</p>;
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
      {message.editedAt && !message.withdrawn ? (
        <span className="text-muted-foreground text-xs">{t("edited")}</span>
      ) : null}
      {message.mine && message.readBy.length > 0 ? (
        <span className="text-muted-foreground text-xs">
          {t("readBy", { names: message.readBy.map((one) => one.name).join(", ") })}
        </span>
      ) : null}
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
                start(async () => onOutcome(await withdrawMessageAction(leaseId, message.id, tenant))),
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

/**
 * FR-COM-01: "Messages", the thread of a lease between its landlords and its tenants, a card of the lease for the
 * landlord and of the tenant's lease for a tenant. Opening it marks what was received as read.
 */
export function MessagesPanel({
  leaseId,
  thread,
  tenant = false,
}: {
  leaseId: string;
  thread: MessageThread | null;
  tenant?: boolean;
}) {
  const t = useTranslations("leases.messages");
  const id = useId();
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  // Optimistic: the message shows at once while it is sent; it goes if the server refuses it.
  const [optimistic, setOptimistic] = useState<string>();
  const unread = thread?.unreadCount ?? 0;
  useEffect(() => {
    if (unread > 0) void markMessagesReadAction(leaseId, tenant);
  }, [unread, leaseId, tenant]);
  return (
    <Card className="max-w-3xl">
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
            {thread.messages.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("empty")}</p>
            ) : (
              <ul className="grid gap-2">
                {thread.messages.map((message) => (
                  <Bubble
                    key={message.id}
                    leaseId={leaseId}
                    message={message}
                    tenant={tenant}
                    onOutcome={(next) => setProblem(messageProblem(next))}
                  />
                ))}
              </ul>
            )}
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
                className="grid gap-2"
                action={(data) => {
                  const body = String(data.get("body") ?? "").trim();
                  if (body) setOptimistic(body);
                  start(async () => {
                    const outcome = await sendMessageAction(leaseId, tenant, data);
                    setOptimistic(undefined);
                    setProblem(messageProblem(outcome));
                  });
                }}
              >
                <label htmlFor={`${id}-body`} className="text-sm">
                  {t("write")}
                </label>
                <Textarea id={`${id}-body`} name="body" maxLength={BODY_MAX} required rows={3} />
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
