import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  BODY_MAX,
  isId,
  messageProblem,
  messagesFromThread,
  messageThreadSchema,
  parseDraft,
} from "@/features/leases/schemas/messages.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
vi.mock("@/server/config/env", () => ({ getServerEnv: () => ({ bffBaseUrl: "http://bff.test" }) }));

const LEASE = "0197a000-0000-7000-8000-000000000001";
const MESSAGE = "0197a000-0000-7000-8000-000000000009";
const answer = (status: number, body: unknown) =>
  vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify(body), { status }));
const form = (body: string) => {
  const data = new FormData();
  data.set("body", body);
  return data;
};
const thread = {
  leaseId: LEASE,
  readOnly: false,
  unreadCount: 1,
  messages: [
    {
      id: MESSAGE,
      authorId: LEASE,
      authorName: "Ana",
      authorSide: "TENANT",
      createdAt: "2027-01-12T15:00:00Z",
      withdrawn: false,
      mine: false,
      editable: false,
      readBy: [],
    },
  ],
};

describe("the messages of a lease (FR-COM-01)", () => {
  beforeEach(() => {
    revalidatePath.mockClear();
    vi.unstubAllGlobals();
  });

  it("reads the thread, with a body that is missing once withdrawn", () => {
    expect(messageThreadSchema.parse(thread).messages[0]?.body).toBeUndefined();
    expect(messageThreadSchema.safeParse({ leaseId: LEASE }).success).toBe(false);
  });

  it("treats a missing message thread as no available messages", () => {
    expect(messagesFromThread(null)).toEqual([]);
    expect(messagesFromThread(messageThreadSchema.parse(thread))).toHaveLength(1);
  });

  it("keeps a message of 1 to 5,000 characters, stripped", () => {
    expect(parseDraft(form("  Bonjour  "))).toEqual({ ok: true, body: { body: "Bonjour" } });
    expect(parseDraft(form("   "))).toEqual({ ok: false, reason: "body" });
    expect(parseDraft(form("x".repeat(BODY_MAX + 1)))).toEqual({ ok: false, reason: "body" });
    expect(parseDraft(new FormData())).toEqual({ ok: false, reason: "body" });
    expect(isId(LEASE)).toBe(true);
    expect(isId("nope")).toBe(false);
  });

  it("names what went wrong", () => {
    expect(messageProblem({ status: "done" })).toBeUndefined();
    expect(messageProblem({ status: "invalid", reason: "body" })).toBe("body");
    expect(messageProblem({ status: "refused", message: undefined })).toBe("refused");
  });

  it("fetches the thread of the landlord and of the tenant, null when it cannot be read", async () => {
    const { fetchMessageThread } = await import("@/features/leases/server/messages.service");
    const fetcher = answer(200, thread);
    vi.stubGlobal("fetch", fetcher);
    expect((await fetchMessageThread(LEASE, "fr-CA"))?.unreadCount).toBe(1);
    expect(String(fetcher.mock.calls[0]?.[0])).toContain(`/pages/leases/${LEASE}/messages`);
    await fetchMessageThread(LEASE, "fr-CA", true);
    expect(String(fetcher.mock.calls[1]?.[0])).toContain(`/pages/tenant/leases/${LEASE}/messages`);
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await fetchMessageThread(LEASE, "fr-CA")).toBeNull();
  });

  it("forwards a thread search query to the BFF page", async () => {
    const { fetchMessageThread } = await import("@/features/leases/server/messages.service");
    const fetcher = answer(200, thread);
    vi.stubGlobal("fetch", fetcher);
    expect((await fetchMessageThread(LEASE, "en-CA", false, "chauffage"))?.messages).toHaveLength(1);
    expect(String(fetcher.mock.calls[0]?.[0])).toContain(`/pages/leases/${LEASE}/messages?q=chauffage`);
  });

  it("sends, reads, edits and withdraws on the right route for each side", async () => {
    const service = await import("@/features/leases/server/messages.service");
    const fetcher = answer(200, {});
    vi.stubGlobal("fetch", fetcher);
    const urls = () => fetcher.mock.calls.map((call) => String(call[0]).replace("http://bff.test", ""));

    expect(await service.sendMessage(LEASE, form("Bonjour"), "fr-CA", false)).toEqual({ status: "done" });
    await service.sendMessage(LEASE, form("Bonjour"), "fr-CA", true);
    await service.markMessagesRead(LEASE, "fr-CA", false);
    await service.markMessagesRead(LEASE, "fr-CA", true);
    await service.editMessage(LEASE, MESSAGE, form("Corrigé"), "fr-CA", false);
    await service.editMessage(LEASE, MESSAGE, form("Corrigé"), "fr-CA", true);
    await service.withdrawMessage(LEASE, MESSAGE, "fr-CA", false);
    await service.withdrawMessage(LEASE, MESSAGE, "fr-CA", true);

    expect(urls()).toEqual([
      `/actions/send-message/${LEASE}`,
      `/actions/send-tenant-message/${LEASE}`,
      `/actions/read-messages/${LEASE}`,
      `/actions/read-tenant-messages/${LEASE}`,
      `/actions/edit-message/${LEASE}/${MESSAGE}`,
      `/actions/edit-tenant-message/${LEASE}/${MESSAGE}`,
      `/actions/withdraw-message/${LEASE}/${MESSAGE}`,
      `/actions/withdraw-tenant-message/${LEASE}/${MESSAGE}`,
    ]);
  });

  it("refuses what is invalid before calling the core, and passes the core's refusal on", async () => {
    const service = await import("@/features/leases/server/messages.service");
    const fetcher = answer(422, { title: "Refusé", detail: "Trop tard" });
    vi.stubGlobal("fetch", fetcher);
    expect(await service.sendMessage("nope", form("Bonjour"), "fr-CA", false)).toEqual({
      status: "invalid",
      reason: "id",
    });
    expect(await service.sendMessage(LEASE, form(" "), "fr-CA", false)).toEqual({ status: "invalid", reason: "body" });
    expect(await service.markMessagesRead("nope", "fr-CA", false)).toEqual({ status: "invalid", reason: "id" });
    expect(await service.editMessage(LEASE, "nope", form("a"), "fr-CA", false)).toEqual({
      status: "invalid",
      reason: "id",
    });
    expect(await service.editMessage(LEASE, MESSAGE, form(" "), "fr-CA", false)).toEqual({
      status: "invalid",
      reason: "body",
    });
    expect(await service.withdrawMessage("nope", MESSAGE, "fr-CA", false)).toEqual({ status: "invalid", reason: "id" });
    expect(fetcher).not.toHaveBeenCalled();
    expect((await service.withdrawMessage(LEASE, MESSAGE, "fr-CA", false)).status).toBe("refused");
  });

  it("refreshes the page of the side that wrote, only when it worked", async () => {
    const actions = await import("@/features/leases/server/messages.actions");
    vi.stubGlobal("fetch", answer(200, {}));
    await actions.sendMessageAction(LEASE, false, form("Bonjour"));
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/leases/[leaseId]", "page");
    await actions.markMessagesReadAction(LEASE, true);
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/tenant/[leaseId]", "page");
    await actions.editMessageAction(LEASE, MESSAGE, true, form("Corrigé"));
    await actions.withdrawMessageAction(LEASE, MESSAGE, false);
    expect(revalidatePath).toHaveBeenCalledTimes(4);
    revalidatePath.mockClear();
    await actions.sendMessageAction(LEASE, false, form(" "));
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("reporting a message (FR-COM-01 BR-10)", () => {
  const withReason = (reason: string) => {
    const data = new FormData();
    data.set("reason", reason);
    return data;
  };

  beforeEach(() => vi.unstubAllGlobals());

  it("FR-COM-01 BR-10: reports on each side's route with the stripped reason, or none", async () => {
    const service = await import("@/features/leases/server/messages.service");
    const fetcher = answer(200, {});
    vi.stubGlobal("fetch", fetcher);
    expect(await service.reportMessage(LEASE, MESSAGE, withReason("  Ton menaçant "), "fr-CA", false)).toEqual({
      status: "done",
    });
    await service.reportMessage(LEASE, MESSAGE, new FormData(), "fr-CA", true);
    const calls = fetcher.mock.calls.map((call) => [
      String(call[0]).replace("http://bff.test", ""),
      JSON.parse(String((call[1] as RequestInit).body)),
    ]);
    expect(calls).toEqual([
      [`/actions/report-message/${LEASE}/${MESSAGE}`, { reason: "Ton menaçant" }],
      [`/actions/report-tenant-message/${LEASE}/${MESSAGE}`, { reason: null }],
    ]);
  });

  it("refuses a wrong id or a reason over 500 characters before calling the core", async () => {
    const service = await import("@/features/leases/server/messages.service");
    const actions = await import("@/features/leases/server/messages.actions");
    const fetcher = answer(422, { title: "Refusé" });
    vi.stubGlobal("fetch", fetcher);
    expect(await service.reportMessage("nope", MESSAGE, new FormData(), "fr-CA", false)).toEqual({
      status: "invalid",
      reason: "id",
    });
    expect(await service.reportMessage(LEASE, MESSAGE, withReason("x".repeat(501)), "fr-CA", false)).toEqual({
      status: "invalid",
      reason: "reason",
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect((await actions.reportMessageAction(LEASE, MESSAGE, true, new FormData())).status).toBe("refused");
  });
});

describe("the PDF export of a thread (FR-COM-01 AC-9)", () => {
  const DOCUMENT = "0197a000-0000-7000-8000-00000000000d";
  const urlOf = (call: unknown[]) => String(call[0]).replace("http://bff.test", "");

  beforeEach(() => vi.unstubAllGlobals());

  it("FR-COM-01 AC-9: exports on each side's route, then opens the kept PDF from its short-lived link", async () => {
    const service = await import("@/features/leases/server/messages.service");
    const fetcher = vi.fn(async (...args: unknown[]) => {
      const url = urlOf(args);
      const body = url.includes("download-url") ? { url: "https://files.test/thread.pdf" } : { documentId: DOCUMENT };
      return new Response(JSON.stringify(body), { status: url.includes("download-url") ? 200 : 201 });
    });
    vi.stubGlobal("fetch", fetcher);

    expect(await service.exportMessages(LEASE, "fr-CA", false)).toEqual({
      status: "link",
      url: "https://files.test/thread.pdf",
    });
    expect(await service.exportMessages(LEASE, "en-CA", true)).toEqual({
      status: "link",
      url: "https://files.test/thread.pdf",
    });
    expect(fetcher.mock.calls.map(urlOf)).toEqual([
      `/actions/export-messages/${LEASE}`,
      `/actions/document-download-url/${DOCUMENT}`,
      `/actions/export-tenant-messages/${LEASE}`,
      `/actions/tenant-document-download-url/${LEASE}/${DOCUMENT}`,
    ]);
  });

  it("refuses a wrong id, passes a refusal on, and still says done when only the link fails", async () => {
    const service = await import("@/features/leases/server/messages.service");
    expect(await service.exportMessages("nope", "fr-CA", false)).toEqual({ status: "invalid", reason: "id" });

    vi.stubGlobal("fetch", answer(404, { title: "Introuvable" }));
    expect((await service.exportMessages(LEASE, "fr-CA", false)).status).toBe("refused");

    vi.stubGlobal("fetch", answer(201, { documentId: "nope" }));
    expect(await service.exportMessages(LEASE, "fr-CA", false)).toEqual({ status: "refused", message: undefined });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (...args: unknown[]) =>
        urlOf(args).includes("download-url")
          ? new Response(JSON.stringify({ title: "Non" }), { status: 403 })
          : new Response(JSON.stringify({ documentId: DOCUMENT }), { status: 201 }),
      ),
    );
    expect(await service.exportMessages(LEASE, "fr-CA", true)).toEqual({ status: "done" });
  });

  it("the action does not refresh the page, and a link is not a problem", async () => {
    const actions = await import("@/features/leases/server/messages.actions");
    revalidatePath.mockClear();
    vi.stubGlobal("fetch", answer(404, {}));
    expect((await actions.exportMessagesAction(LEASE, false)).status).toBe("refused");
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(messageProblem({ status: "link", url: "https://files.test/a.pdf" })).toBeUndefined();
  });
});

describe("a landlord message that mentions a forbidden action (FR-ARR-06)", () => {
  it("is refused with the explanation instead of the generic words", async () => {
    vi.unstubAllGlobals();
    const service = await import("@/features/leases/server/messages.service");
    vi.stubGlobal("fetch", answer(422, { code: "text.self_help_blocked", detail: "Action interdite" }));
    const outcome = await service.sendMessage(LEASE, form("On va changer la serrure"), "fr-CA", false);
    expect(outcome).toEqual({ status: "refused", message: "Action interdite", selfHelp: true });
    expect(messageProblem(outcome)).toBe("selfHelp");
  });
});
