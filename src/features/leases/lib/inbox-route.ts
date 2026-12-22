import type { InboxItem } from "../schemas/inbox.schema";

export function threadHref(item: InboxItem, tenant: boolean): string {
  return tenant ? `/tenant/messages/threads/${item.threadId}` : `/messages/threads/${item.threadId}`;
}
