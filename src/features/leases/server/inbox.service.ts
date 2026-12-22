import "server-only";

import { fetchBffPage } from "@/server/bff-pages/client";

import { type Inbox, inboxSchema } from "../schemas/inbox.schema";

export type InboxFilters = {
  unread?: boolean;
  buildingId?: string;
  leaseId?: string;
  type?: string;
  page?: number;
  pageSize?: number;
};

export function fetchInbox(tenant: boolean, language: string, filters: InboxFilters = {}): Promise<Inbox> {
  return fetchBffPage(
    tenant ? "tenant.messages.inbox" : "messages.inbox",
    tenant ? "/pages/my-messages" : "/pages/inbox",
    inboxSchema,
    {
      language,
      query: Object.fromEntries(
        Object.entries(filters).map(([key, value]) => [key, value === undefined ? undefined : String(value)]),
      ),
    },
  );
}
