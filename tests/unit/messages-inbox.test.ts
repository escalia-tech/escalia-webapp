import { describe, expect, it, vi } from "vitest";

import { highlightMatches } from "@/features/leases/lib/highlight-match";
import { threadHref } from "@/features/leases/lib/inbox-route";
import { inboxSchema } from "@/features/leases/schemas/inbox.schema";

const leaseId = "0197a000-0000-7000-8000-000000000001";
const threadId = "0197a000-0000-7000-8000-000000000002";
const repairId = "0197a000-0000-7000-8000-000000000003";

describe("message inbox (FR-COM-01 I4)", () => {
  it("accepts paged inbox rows with previews capped at 120 characters", () => {
    const preview = "x".repeat(120);
    const result = inboxSchema.parse({
      items: [
        {
          threadId,
          type: "LEASE",
          leaseId,
          subjectOrAddress: "4 rue Exemple",
          lastMessagePreview: preview,
          unreadCount: 2,
          readOnly: false,
        },
      ],
      pageInfo: { page: 1, pageSize: 25, totalCount: 1 },
    });
    expect(result.items[0]?.lastMessagePreview).toHaveLength(120);
    expect(
      inboxSchema.safeParse({
        items: [
          { threadId, type: "LEASE", leaseId, lastMessagePreview: `${preview}x`, unreadCount: 0, readOnly: false },
        ],
        pageInfo: { page: 1, pageSize: 25, totalCount: 1 },
      }).success,
    ).toBe(false);
  });

  it("opens each conversation by its participant-scoped thread id", () => {
    const base = { threadId, type: "LEASE" as const, unreadCount: 0, readOnly: false };
    expect(threadHref({ ...base, leaseId }, false)).toBe(`/messages/threads/${threadId}`);
    expect(threadHref({ ...base, leaseId }, true)).toBe(`/tenant/messages/threads/${threadId}`);
    expect(threadHref({ ...base, type: "REPAIR", repairRequestId: repairId }, true)).toBe(
      `/tenant/messages/threads/${threadId}`,
    );
    expect(threadHref({ ...base, type: "ARREARS", arrearsCaseId: repairId }, false)).toBe(
      `/messages/threads/${threadId}`,
    );
  });

  it("highlights accent-insensitive matches in the original message text", () => {
    expect(highlightMatches("Réparation déjà faite", "reparation deja")).toEqual([
      { text: "Réparation déjà", match: true },
      { text: " faite", match: false },
    ]);
  });

  it("fetches landlord and tenant inboxes using the role-specific BFF page and filters", async () => {
    const cookie = { toString: () => "ESCALIA_SESSION=abc" };
    vi.doMock("next/headers", () => ({ cookies: async () => cookie }));
    vi.doMock("@/server/config/env", () => ({ getServerEnv: () => ({ bffBaseUrl: "http://bff.test" }) }));
    const fetcher = vi.fn(
      async (..._args: unknown[]) =>
        new Response(JSON.stringify({ items: [], pageInfo: { page: 1, pageSize: 5, totalCount: 0 } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetcher);
    const { fetchInbox } = await import("@/features/leases/server/inbox.service");
    await fetchInbox(false, "en-CA", { unread: true, pageSize: 5 });
    await fetchInbox(true, "en-CA", { leaseId, unread: true });
    expect(String(fetcher.mock.calls[0]?.[0])).toContain("/pages/inbox?unread=true&pageSize=5");
    expect(String(fetcher.mock.calls[1]?.[0])).toContain(`/pages/my-messages?leaseId=${leaseId}&unread=true`);
  });
});
