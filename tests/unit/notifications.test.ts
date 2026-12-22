import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  notificationsPageSchema,
  parsePreferencesForm,
  toNotifications,
} from "@/features/notifications/schemas/notifications.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));

const ID = "0197a000-0000-7000-8000-000000000001";
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

const page = {
  items: [
    {
      id: ID,
      code: "RENT_DUE_SOON",
      category: "OPERATIONAL",
      title: "Loyer à venir",
      body: "Le loyer arrive à échéance.",
      createdAt: "2027-04-01T12:00:00Z",
    },
  ],
  unreadCount: 1,
  total: 1,
  page: 1,
  pageSize: 20,
};

const preferences = {
  preferences: {
    categories: [{ category: "OPERATIONAL", channels: ["IN_APP"], locked: false }],
    digestFrequency: "DAILY",
    quietHoursEnabled: false,
    emailInvalid: false,
    pushSubscribed: false,
  },
};

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("notification schemas (FR-COM-02)", () => {
  it("C1: links only supported notifications to known application routes", () => {
    const item = page.items[0];
    const items = toNotifications(
      notificationsPageSchema.parse({
        ...page,
        items: [
          { ...item, code: "LEASE_ENDING", data: { leaseId: ID } },
          { ...item, code: "ARREARS_REMINDER_FERME", data: { leaseId: ID, paymentLink: "https://example.test" } },
          { ...item, code: "PAYMENT_SIGNALLED" },
          { ...item, code: "LEASE_ENDING", data: { leaseId: "//example.test", link: "https://example.test" } },
          { ...item, code: "ORG_INVITATION", data: { leaseId: ID, link: "https://example.test" } },
        ],
      }),
    );

    expect(items.map((entry) => entry.href)).toEqual([
      `/leases/${ID}`,
      `/tenant/${ID}?tab=payments#tenant-rent-title`,
      "/payments",
      undefined,
      undefined,
    ]);
    expect(items[0]).not.toHaveProperty("data");
  });

  it.each([
    ["RENT_DUE_SOON", { leaseId: ID }, `/tenant/${ID}?tab=payments`],
    ["LETTER_RECEIVED", { leaseId: ID }, `/tenant/${ID}?tab=documents`],
    ["LEASE_LANGUAGE_CHOICE", { leaseId: ID }, `/tenant/${ID}`],
    ["TENANT_JOINED", { leaseId: ID }, `/leases/${ID}`],
    ["SIGNATURE_REQUESTED", { requestId: ID, link: "https://example.test/sign/x" }, `/sign/${ID}`],
    ["SIGNING_COMPLETED", {}, "/documents"],
    ["MESSAGE_RECEIVED", { leaseId: ID, side: "TENANT" }, `/tenant/${ID}#tenant-messages`],
    ["MESSAGE_RECEIVED", { leaseId: ID, side: "LANDLORD" }, `/leases/${ID}`],
    ["MESSAGE_UNREAD", { leaseId: ID, side: "TENANT" }, `/tenant/${ID}#tenant-messages`],
    ["MESSAGE_UNREAD", { leaseId: ID, side: "LANDLORD" }, `/leases/${ID}`],
    ["PAYMENT_METHOD_REQUEST_DECIDED", { leaseId: ID, side: "TENANT" }, `/tenant/${ID}?tab=payments`],
    ["MODIFICATION_NOTICE_RECEIVED", { leaseId: ID, noticeId: ID }, `/tenant/${ID}/notices/${ID}`],
    ["MODIFICATION_DEEMED_ACCEPTED", { leaseId: ID, noticeId: ID, side: "LANDLORD" }, `/leases/${ID}`],
    ["PLAN_AT_RISK", { caseId: ID, side: "LANDLORD" }, `/payments/arrears/${ID}`],
    ["PLAN_AT_RISK", { caseId: ID, side: "TENANT" }, "/tenant"],
    ["MOVE_OUT_STARTED", { leaseId: ID, forTenant: "yes" }, `/tenant/${ID}`],
    ["MOVE_OUT_STARTED", { leaseId: ID, forLandlord: "yes" }, `/leases/${ID}`],
    ["IMPORT_COMPLETED", { batchId: ID }, `/imports/leases/${ID}`],
    ["IMPORTED_LEASE_TO_CONFIRM", { fileId: ID }, `/imports/leases/files/${ID}`],
    ["MAINTENANCE_DUE_SOON", { buildingId: ID }, `/buildings/${ID}`],
    ["ENTRY_OTHER_TIME_PROPOSED", { unitId: ID }, `/units/${ID}`],
    ["ENTRY_NOTICE", {}, "/tenant"],
    ["FORMAL_NOTICE_DELIVERED", { leaseId: ID, caseId: ID }, `/tenant/${ID}/demands/${ID}`],
  ])("C1: links %s with %o to %s", (code, data, href) => {
    const [linked] = toNotifications(
      notificationsPageSchema.parse({ ...page, items: [{ ...page.items[0], code, data }] }),
    );
    expect(linked?.href).toBe(href);
  });

  it("C1: an id that is not a UUID links nowhere", () => {
    const [linked] = toNotifications(
      notificationsPageSchema.parse({
        ...page,
        items: [{ ...page.items[0], code: "RENT_DUE_SOON", data: { leaseId: "../settings" } }],
      }),
    );
    expect(linked?.href).toBeUndefined();
  });

  it.each([
    ["REPAIR_REQUESTED", "/maintenance"],
    ["REPAIR_REQUESTED_URGENT", "/maintenance"],
    ["REPAIR_REOPENED", "/maintenance"],
    ["REPAIR_REQUEST_CONFIRMATION", "/tenant/repairs"],
    ["REPAIR_STATE_CHANGED", "/tenant/repairs"],
  ])("C1: routes %s to %s only with a valid repair UUID", (code, route) => {
    const item = { ...page.items[0], code };
    const link = "https://example.test/repair";
    const items = toNotifications(
      notificationsPageSchema.parse({
        ...page,
        items: [
          { ...item, data: { repairId: ID, link } },
          { ...item, data: { leaseId: ID, link } },
          { ...item, data: { repairId: `${ID}/../payments`, link } },
          { ...item },
          { ...item, code: "REPAIR_UNKNOWN", data: { repairId: ID, link } },
        ],
      }),
    );

    expect(items.map((entry) => entry.href)).toEqual([`${route}/${ID}`, undefined, undefined, undefined, undefined]);
  });

  it("reads the page and turns a missing read time into null", () => {
    const items = toNotifications(notificationsPageSchema.parse(page));

    expect(items[0]?.readAt).toBeNull();
    expect(
      toNotifications({ ...page, items: [{ ...page.items[0], readAt: "2027-04-02T00:00:00Z" }] } as never)[0]?.readAt,
    ).toBe("2027-04-02T00:00:00Z");
  });

  it("builds the preferences body, without the locked categories", () => {
    const parsed = parsePreferencesForm(
      form({
        digestFrequency: "WEEKLY",
        operationalEmail: "on",
        operationalPush: "on",
        quietHoursEnabled: "on",
        quietFrom: "21:00",
        quietTo: "08:00",
      }),
    );

    expect(parsed).toEqual({
      ok: true,
      body: {
        categories: [{ category: "OPERATIONAL", channels: ["IN_APP", "EMAIL", "WEB_PUSH"] }],
        digestFrequency: "WEEKLY",
        quietHoursEnabled: true,
        quietFrom: "21:00",
        quietTo: "08:00",
      },
    });
    const plain = parsePreferencesForm(form({ digestFrequency: "OFF", quietFrom: "x" }));
    expect(plain.ok && plain.body.categories[0]?.channels).toEqual(["IN_APP"]);
    expect(plain.ok && "quietFrom" in plain.body).toBe(false);
  });

  it("refuses an unknown digest and incomplete quiet hours", () => {
    expect(parsePreferencesForm(form({ digestFrequency: "HOURLY" }))).toEqual({ ok: false, reason: "digest" });
    expect(parsePreferencesForm(new FormData())).toEqual({ ok: false, reason: "digest" });
    expect(
      parsePreferencesForm(form({ digestFrequency: "DAILY", quietHoursEnabled: "on", quietFrom: "25:00" })),
    ).toEqual({
      ok: false,
      reason: "time",
    });
  });
});

describe("notification service and actions (FR-COM-02)", () => {
  beforeEach(() => {
    vi.resetModules();
    revalidatePath.mockClear();
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("loads the bell, and says unavailable when the BFF fails", async () => {
    const { getNotifications } = await import("@/features/notifications/server/notifications.service");

    vi.stubGlobal("fetch", answer(200, page));
    expect(await getNotifications("fr-CA")).toMatchObject({ status: "ready", unreadCount: 1 });
    vi.stubGlobal("fetch", answer(401, { code: "auth.required" }));
    expect(await getNotifications("fr-CA")).toEqual({ status: "unavailable" });
  });

  it("loads the preferences, or null", async () => {
    const { getPreferences } = await import("@/features/notifications/server/notifications.service");

    vi.stubGlobal("fetch", answer(200, preferences));
    expect((await getPreferences("fr-CA"))?.digestFrequency).toBe("DAILY");
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await getPreferences("fr-CA")).toBeNull();
  });

  it("marks read through the BFF and refuses a malformed id", async () => {
    const { markRead } = await import("@/features/notifications/server/notifications.service");
    const fetcher = answer(200, { unreadCount: 0 });
    vi.stubGlobal("fetch", fetcher);

    expect(await markRead(null, "fr-CA")).toEqual({ status: "done" });
    expect(await markRead([ID], "fr-CA")).toEqual({ status: "done" });
    expect(await markRead(["nope"], "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(fetcher).toHaveBeenCalledTimes(2);
    vi.stubGlobal("fetch", answer(422, { code: "x" }));
    expect((await markRead(null, "fr-CA")).status).toBe("refused");
  });

  it("saves the preferences, and reports invalid or refused forms", async () => {
    const { savePreferences } = await import("@/features/notifications/server/notifications.service");

    vi.stubGlobal("fetch", answer(200, preferences.preferences));
    expect(await savePreferences(form({ digestFrequency: "DAILY" }), "fr-CA")).toEqual({ status: "done" });
    expect(await savePreferences(form({ digestFrequency: "?" }), "fr-CA")).toEqual({
      status: "invalid",
      reason: "digest",
    });
    vi.stubGlobal("fetch", answer(422, { code: "x" }));
    expect((await savePreferences(form({ digestFrequency: "DAILY" }), "fr-CA")).status).toBe("refused");
  });

  it("revalidates the layout only when something changed", async () => {
    const actions = await import("@/features/notifications/server/notifications.actions");

    vi.stubGlobal("fetch", answer(200, { unreadCount: 0 }));
    expect(await actions.markAllReadAction()).toEqual({ status: "done" });
    expect(await actions.markReadAction(ID)).toEqual({ status: "done" });
    expect(await actions.savePreferencesAction(undefined, form({ digestFrequency: "DAILY" }))).toEqual({
      status: "done",
    });
    expect(revalidatePath).toHaveBeenCalledTimes(3);
    revalidatePath.mockClear();
    expect(await actions.markReadAction("nope")).toEqual({ status: "invalid", reason: "id" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("web push (FR-COM-02 BR-4)", () => {
  beforeEach(() => {
    vi.resetModules();
    revalidatePath.mockClear();
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
  });
  afterEach(() => vi.unstubAllGlobals());

  const browser = { endpoint: "https://push.example.test/abc", keys: { p256dh: "key", auth: "secret" } };

  it("reads the browser's subscription and refuses anything that is not https or has no keys", async () => {
    const { parsePushSubscription } = await import("@/features/notifications/schemas/notifications.schema");

    expect(parsePushSubscription(browser)).toEqual({
      endpoint: "https://push.example.test/abc",
      p256dh: "key",
      auth: "secret",
    });
    expect(parsePushSubscription({ ...browser, endpoint: "http://push.example.test/abc" })).toBeNull();
    expect(parsePushSubscription({ endpoint: browser.endpoint })).toBeNull();
    expect(parsePushSubscription(null)).toBeNull();
  });

  it("registers and removes a subscription through the BFF, and revalidates only on success", async () => {
    const actions = await import("@/features/notifications/server/notifications.actions");
    const fetcher = answer(200, {});
    vi.stubGlobal("fetch", fetcher);

    expect(await actions.registerPushAction(browser)).toEqual({ status: "done" });
    expect(await actions.removePushAction(browser.endpoint)).toEqual({ status: "done" });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(revalidatePath).toHaveBeenCalledTimes(2);
    revalidatePath.mockClear();
    expect(await actions.registerPushAction({ endpoint: "nope" })).toEqual({ status: "invalid", reason: "push" });
    expect(await actions.removePushAction("http://x")).toEqual({ status: "invalid", reason: "push" });
    vi.stubGlobal("fetch", answer(422, { code: "x" }));
    expect((await actions.registerPushAction(browser)).status).toBe("refused");
    expect((await actions.removePushAction(browser.endpoint)).status).toBe("refused");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("reads the server key from the preferences page", async () => {
    const { getPreferences } = await import("@/features/notifications/server/notifications.service");
    vi.stubGlobal("fetch", answer(200, { preferences: { ...preferences.preferences, vapidPublicKey: "BKey" } }));

    expect((await getPreferences("fr-CA"))?.vapidPublicKey).toBe("BKey");
  });
});
