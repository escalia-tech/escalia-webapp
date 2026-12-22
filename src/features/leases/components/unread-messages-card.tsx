import { MessageCircle } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";

import { threadHref } from "../lib/inbox-route";
import { fetchInbox } from "../server/inbox.service";
import { LiveRefresh } from "./live-refresh";

export async function UnreadMessagesCard({ tenant = false }: { tenant?: boolean }) {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("messages.inbox")]);
  const href = tenant ? "/tenant/messages" : "/messages";
  const title = tenant ? t("tenantCardTitle") : t("landlordCardTitle");
  const inbox = await fetchInbox(tenant, locale, { unread: true, page: 1, pageSize: 5 }).catch(() => null);
  return (
    <>
      <LiveRefresh type="unread" />
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageCircle aria-hidden="true" className="size-5" />
            {title}
          </CardTitle>
          <Button asChild size="sm" variant="outline">
            <Link href={href}>{t("viewAll")}</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {inbox === null || inbox.items.length === 0 ? (
            <p className="text-muted-foreground text-sm">{tenant ? t("tenantEmpty") : t("landlordEmpty")}</p>
          ) : (
            <ul className="divide-y">
              {inbox.items.map((item) => (
                <li className="py-3 first:pt-0 last:pb-0" key={item.threadId}>
                  <Link
                    className="focus-visible:ring-ring flex min-h-10 items-center justify-between gap-4 rounded-sm text-sm hover:underline focus-visible:ring-2 focus-visible:outline-none"
                    href={threadHref(item, tenant)}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{item.subjectOrAddress ?? item.type}</span>
                      <span className="text-muted-foreground mt-1 block truncate">{item.lastMessagePreview}</span>
                    </span>
                    <span className="shrink-0 tabular-nums">{item.unreadCount}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
