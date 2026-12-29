"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";

import { Bell } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { subscribeLiveEvent } from "@/features/leases/lib/live-thread";
import { markAllReadAction, markReadAction } from "@/features/notifications/server/notifications.actions";
import type { NotificationsState } from "@/features/notifications/types";
import { Link, useRouter } from "@/i18n/navigation";
import { TIME_ZONE } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The bell (FR-COM-02): the notifications the core wrote for the signed-in person, unread first, with "mark all
 * as read" and a link to the preferences. Without a BFF session the state is "unavailable" and says so.
 */
export function NotificationsMenu({ state }: { state: NotificationsState }) {
  const t = useTranslations("shell.header.notifications");
  const format = useFormatter();
  const router = useRouter();
  useEffect(() => subscribeLiveEvent("notification", () => router.refresh()), [router]);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  // UX audit PR-14: a notification looks read at once; the server's answer then refreshes the list.
  const [read, markRead] = useOptimistic<{ all: boolean; ids: string[] }, string | "all">(
    { all: false, ids: [] },
    (current, id) => (id === "all" ? { ...current, all: true } : { ...current, ids: [...current.ids, id] }),
  );
  const unread = (item: { id: string; readAt: string | null }) =>
    item.readAt === null && !read.all && !read.ids.includes(item.id);
  let count = 0;
  if (state.status === "ready" && !read.all) {
    const justRead = state.items.filter((item) => item.readAt === null && read.ids.includes(item.id)).length;
    count = Math.max(0, state.unreadCount - justRead);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={`${t("label")} — ${t("unread", { count })}`}
        >
          <Bell className="size-[18px]" aria-hidden />
          {count > 0 ? (
            <span
              aria-hidden
              className="bg-primary ring-header absolute top-1.5 right-1.5 size-2 rounded-full ring-2"
            />
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] gap-0 p-0">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="text-base leading-[22px] font-semibold">{t("title")}</h2>
          {state.status === "ready" ? <Badge variant="secondary">{t("unread", { count })}</Badge> : null}
        </div>
        {state.status === "ready" ? (
          <>
            {state.items.length === 0 ? (
              <p className="text-muted-foreground px-4 py-6 text-sm">{t("empty")}</p>
            ) : (
              <ul className="max-h-96 divide-y overflow-y-auto">
                {state.items.map((item) => (
                  <li key={item.id} className={cn("px-4 py-3", unread(item) && "bg-muted/40")}>
                    <p className={cn("text-sm", unread(item) && "font-semibold")}>
                      {item.href ? (
                        <Link
                          href={item.href}
                          className="underline"
                          onClick={() => {
                            setOpen(false);
                            if (unread(item)) {
                              startTransition(async () => {
                                markRead(item.id);
                                await markReadAction(item.id);
                              });
                            }
                          }}
                        >
                          {item.title}
                        </Link>
                      ) : (
                        item.title
                      )}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-sm">{item.body}</p>
                    <p className="text-muted-foreground mt-1 flex items-center justify-between gap-2 text-xs">
                      <time dateTime={item.createdAt}>
                        {format.dateTime(new Date(item.createdAt), {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: TIME_ZONE,
                        })}
                      </time>
                      {unread(item) ? (
                        <Button
                          variant="link"
                          size="sm"
                          className="h-auto p-0 text-xs pointer-coarse:min-h-11"
                          onClick={() =>
                            startTransition(async () => {
                              markRead(item.id);
                              await markReadAction(item.id);
                            })
                          }
                        >
                          {t("markRead")}
                        </Button>
                      ) : null}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center justify-between gap-2 border-t px-4 py-2.5">
              <Button
                variant="ghost"
                size="sm"
                disabled={pending || count === 0}
                onClick={() =>
                  startTransition(async () => {
                    markRead("all");
                    await markAllReadAction();
                  })
                }
              >
                {t("markAllRead")}
              </Button>
              <Button variant="link" size="sm" asChild>
                <Link href="/settings/notifications">{t("preferences")}</Link>
              </Button>
            </div>
          </>
        ) : (
          <p className="text-muted-foreground px-4 py-6 text-sm">{t("unavailable")}</p>
        )}
      </PopoverContent>
    </Popover>
  );
}
