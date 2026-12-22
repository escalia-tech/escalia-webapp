import { describe, expect, it, vi } from "vitest";

import { highlightMatches } from "@/features/leases/lib/highlight-match";
import { inboxPageHref } from "@/features/leases/lib/inbox-page-url";
import { threadHref } from "@/features/leases/lib/inbox-route";
import { inboxSchema } from "@/features/leases/schemas/inbox.schema";
import { messageSchema, parseDraft } from "@/features/leases/schemas/messages.schema";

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

  it("preserves role-specific filters while paging through inbox results", () => {
    expect(inboxPageHref(false, 2, { unread: true, buildingId: leaseId, type: "REPAIR" })).toBe(
      `/messages?unread=true&buildingId=${leaseId}&type=REPAIR&page=2`,
    );
    expect(inboxPageHref(true, 3, { unread: true, leaseId })).toBe(
      `/tenant/messages?unread=true&leaseId=${leaseId}&page=3`,
    );
    expect(inboxPageHref(true, 2, { buildingId: leaseId, type: "REPAIR" })).toBe("/tenant/messages?page=2");
  });

  it("accepts up to five validated attachment ids in a message draft", () => {
    const draft = new FormData();
    draft.set("body", "Please see the repair photos.");
    draft.append("attachmentDocumentIds", repairId);
    expect(parseDraft(draft)).toEqual({
      ok: true,
      body: { body: "Please see the repair photos.", attachmentDocumentIds: [repairId] },
    });
    for (let index = 0; index < 5; index += 1) draft.append("attachmentDocumentIds", threadId);
    expect(parseDraft(draft)).toEqual({ ok: false, reason: "attachments" });
  });

  it("parses participant-visible message attachment download metadata", () => {
    const parsed = messageSchema.parse({
      id: threadId,
      authorId: leaseId,
      authorName: "Tenant",
      authorSide: "TENANT",
      createdAt: "2026-12-21T12:00:00Z",
      withdrawn: false,
      mine: false,
      editable: false,
      readBy: [],
      attachments: [
        {
          documentId: repairId,
          name: "repair-photo.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 2048,
          sha256: "a".repeat(64),
          downloadUrl: "https://files.example.test/repair-photo",
        },
      ],
    });
    expect(parsed.attachments?.[0]?.name).toBe("repair-photo.jpg");
  });

  it("highlights accent-insensitive matches in the original message text", () => {
    expect(highlightMatches("Réparation déjà faite", "reparation deja")).toEqual([
      { text: "Réparation déjà", match: true },
      { text: " faite", match: false },
    ]);
  });

  it("fetches landlord and tenant inboxes using the role-specific BFF page and filters", async () => {
    const cookie = { toString: () => "ESCALIA_SESSION=abc", get: () => undefined };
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
    await fetchInbox(false, "en-CA", { unread: true, leaseId, page: 2, pageSize: 5 });
    await fetchInbox(true, "en-CA", { leaseId, unread: true, page: 3 });
    expect(String(fetcher.mock.calls[0]?.[0])).toContain(
      `/pages/inbox?unread=true&leaseId=${leaseId}&page=2&pageSize=5`,
    );
    expect(String(fetcher.mock.calls[1]?.[0])).toContain(`/pages/my-messages?leaseId=${leaseId}&unread=true&page=3`);
  });

  it("creates a general conversation only with valid lease, subject, and selected tenant ids", async () => {
    const cookie = { toString: () => "ESCALIA_SESSION=abc", get: () => undefined };
    vi.doMock("next/headers", () => ({ cookies: async () => cookie }));
    vi.doMock("@/server/config/env", () => ({ getServerEnv: () => ({ bffBaseUrl: "http://bff.test" }) }));
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ id: threadId, type: "GENERAL" }), {
          status: 201,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetcher);
    const { createGeneralThread } = await import("@/features/leases/server/messages.service");
    await expect(createGeneralThread(leaseId, "  Question  ", [repairId], "en-CA")).resolves.toEqual({
      status: "created",
      threadId,
    });
    await expect(createGeneralThread(leaseId, "", [repairId], "en-CA")).resolves.toEqual({ status: "invalid" });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, request] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(url)).toContain(`/actions/leases/${leaseId}/threads`);
    expect(request.body).toBe(JSON.stringify({ subject: "Question", tenantIds: [repairId] }));
  });
});
