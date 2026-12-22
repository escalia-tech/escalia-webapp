"use client";

import { useState, useTransition } from "react";

import { MessageCircle, Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";

import type { InboxItem } from "../schemas/inbox.schema";
import { createGeneralThreadAction } from "../server/messages.actions";

type Tenant = { personId: string; legalName: string };

export function GeneralThreadsPanel({
  leaseId,
  threads,
  tenants,
}: {
  leaseId: string;
  threads: InboxItem[];
  tenants: Tenant[];
}) {
  const t = useTranslations("leases.messages.general");
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [problem, setProblem] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <section aria-labelledby="general-threads-title" className="grid gap-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="general-threads-title" className="font-semibold">
            {t("title")}
          </h3>
          <p className="text-muted-foreground text-sm">{t("description")}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setCreating((open) => !open);
            setProblem(false);
          }}
        >
          {creating ? <X aria-hidden="true" className="size-4" /> : <Plus aria-hidden="true" className="size-4" />}
          {creating ? t("cancel") : t("add")}
        </Button>
      </div>
      {threads.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("empty")}</p>
      ) : (
        <ul className="grid gap-2">
          {threads.map((thread) => (
            <li key={thread.threadId}>
              <Link
                className="hover:bg-muted/50 focus-visible:ring-ring flex min-h-12 items-center justify-between gap-3 rounded-md border px-3 py-2 focus-visible:ring-2 focus-visible:outline-none"
                href={`/messages/threads/${thread.threadId}`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{thread.subjectOrAddress || t("untitled")}</span>
                  <span className="text-muted-foreground block truncate text-sm">
                    {thread.lastMessagePreview || t("noMessages")}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {thread.unreadCount > 0 ? (
                    <span className="bg-primary text-primary-foreground rounded-full px-2 py-0.5 text-xs">
                      {thread.unreadCount}
                    </span>
                  ) : null}
                  <MessageCircle aria-hidden="true" className="text-muted-foreground size-4" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {creating ? (
        <form
          action={(form) =>
            startTransition(async () => {
              const result = await createGeneralThreadAction(leaseId, form);
              if (result.status === "created") router.push(`/messages/threads/${result.threadId}`);
              else setProblem(true);
            })
          }
          className="bg-muted/30 grid gap-3 rounded-md p-3"
        >
          <label htmlFor="general-thread-subject" className="grid gap-1 text-sm font-medium">
            {t("subject")}
          </label>
          <Input id="general-thread-subject" name="subject" maxLength={120} required autoFocus />
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">{t("recipients")}</legend>
            {tenants.map((tenant) => (
              <label key={tenant.personId} className="flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" name="tenantIds" value={tenant.personId} className="accent-primary size-4" />
                {tenant.legalName}
              </label>
            ))}
          </fieldset>
          {problem ? (
            <p role="alert" className="text-destructive text-sm">
              {t("failed")}
            </p>
          ) : null}
          <Button type="submit" disabled={pending || tenants.length === 0}>
            {pending ? t("creating") : t("create")}
          </Button>
        </form>
      ) : null}
    </section>
  );
}
