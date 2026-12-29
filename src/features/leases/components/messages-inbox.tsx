import { MessageCircle, MessagesSquare } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { formatDateTime } from "@/lib/format";

import { threadHref } from "../lib/inbox-route";
import type { InboxItem } from "../schemas/inbox.schema";
import { InboxPagination } from "./inbox-pagination";
import { LiveRefresh } from "./live-refresh";

export function MessagesInbox({
  items,
  pageInfo,
  tenant,
  locale,
  emptyText,
  labels,
  filters,
}: {
  items: InboxItem[];
  pageInfo: { page: number; pageSize: number; totalCount: number };
  tenant: boolean;
  locale: string;
  emptyText: string;
  labels: {
    conversation: string;
    latest: string;
    unread: string;
    readOnly: string;
    open: string;
    /** The conversation's kind in words, for a thread that has no subject or address. */
    types: Record<string, string>;
    previous: string;
    next: string;
    pageOf: string;
  };
  filters: { unread: boolean; buildingId?: string; leaseId?: string; type?: string };
}) {
  if (items.length === 0) {
    return (
      <>
        <LiveRefresh type="thread" />
        <Card>
          <CardContent className="flex min-h-56 flex-col items-center justify-center gap-3 p-8 text-center">
            <MessagesSquare aria-hidden="true" className="text-muted-foreground size-8" />
            <p className="text-muted-foreground max-w-lg">{emptyText}</p>
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      <LiveRefresh type="thread" />
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{labels.conversation}</TableHead>
              <TableHead>{labels.latest}</TableHead>
              <TableHead className="text-right">{labels.unread}</TableHead>
              <TableHead className="w-28 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.threadId}>
                <TableCell className="min-w-64">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{item.subjectOrAddress ?? labels.types[item.type] ?? item.type}</span>
                    {item.readOnly ? <Badge variant="secondary">{labels.readOnly}</Badge> : null}
                    {item.unreadCount > 0 ? <Badge>{item.unreadCount}</Badge> : null}
                  </div>
                  <p className="text-muted-foreground mt-1 line-clamp-2 text-sm">
                    {item.lastAuthorName ? `${item.lastAuthorName}: ` : ""}
                    {item.lastMessagePreview ?? ""}
                  </p>
                </TableCell>
                <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                  {item.lastMessageAt ? formatDateTime(item.lastMessageAt, locale) : "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums">{item.unreadCount}</TableCell>
                <TableCell className="text-right">
                  <Button asChild size="sm" variant="outline">
                    <Link href={threadHref(item, tenant)}>
                      <MessageCircle aria-hidden="true" className="size-4" />
                      {labels.open}
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <InboxPagination tenant={tenant} {...pageInfo} filters={filters} labels={labels} />
    </>
  );
}
