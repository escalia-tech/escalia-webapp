import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
const redirect = vi.fn();
vi.mock("@/i18n/navigation", () => ({ redirect: (...args: unknown[]) => redirect(...args) }));

const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const sentBody = (fetcher: ReturnType<typeof answer>, call = 0) =>
  JSON.parse(String((fetcher.mock.calls[call] as unknown as [string, RequestInit])[1].body));

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("organization (FR-PORT-01)", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("APP_ENV", "test");
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
    revalidatePath.mockClear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("ADR-0015: the switcher posts the chosen organization, then the whole app reloads in it", async () => {
    const { chooseOrganizationAction } = await import("@/features/organization/server/switch-organization.actions");
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetcher);
    expect(await chooseOrganizationAction("o2")).toEqual({ ok: true });
    expect(String((fetcher.mock.calls[0] as unknown as [string])[0])).toContain("/actions/choose-organization");
    expect(JSON.parse(String((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({
      organizationId: "o2",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");

    revalidatePath.mockClear();
    vi.stubGlobal("fetch", answer(404, {}));
    expect(await chooseOrganizationAction("o9")).toEqual({ ok: false });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("reads the organization and its members", async () => {
    const { fetchOrganization } = await import("@/features/organization/server/organization.service");
    vi.stubGlobal(
      "fetch",
      answer(200, {
        id: "o1",
        name: "Gestion Fictive",
        role: "OWNER",
        members: [{ personId: "p1", displayName: "Alex", role: "OWNER", acceptedAt: null }],
      }),
    );
    expect((await fetchOrganization("fr-CA")).members).toHaveLength(1);
  });

  it("creates with or without a name, and refuses a name that is too long", async () => {
    const { createOrganizationAction } = await import("@/features/organization/server/organization.actions");
    const fetcher = answer(201, { id: "o1", name: "Alex", role: "OWNER" });
    vi.stubGlobal("fetch", fetcher);

    expect(await createOrganizationAction(undefined, form({ name: "  " }))).toEqual({ status: "saved" });
    expect(sentBody(fetcher)).toEqual({});
    expect(await createOrganizationAction(undefined, form({ name: " Gestion Fictive " }))).toEqual({
      status: "saved",
    });
    expect(sentBody(fetcher, 1)).toEqual({ name: "Gestion Fictive" });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    expect(await createOrganizationAction(undefined, form({ name: "x".repeat(121) }))).toEqual({
      status: "invalid",
    });
    expect(await createOrganizationAction(undefined, new FormData())).toEqual({ status: "saved" });

    vi.stubGlobal("fetch", answer(409, { code: "identity.organization.exists", message: "Déjà créée." }));
    expect(await createOrganizationAction(undefined, form({ name: "" }))).toMatchObject({ status: "refused" });
  });

  it("hybrid OCR: reads the cloud OCR choice, off when the page does not say", async () => {
    const { fetchOrganization } = await import("@/features/organization/server/organization.service");
    vi.stubGlobal("fetch", answer(200, { id: "o1", name: "Gestion Fictive", role: "OWNER", members: [] }));
    expect(await fetchOrganization("fr-CA")).toMatchObject({ cloudOcr: false, cloudOcrAvailable: false });
    vi.stubGlobal(
      "fetch",
      answer(200, {
        id: "o1",
        name: "Gestion Fictive",
        role: "OWNER",
        members: [],
        cloudOcr: true,
        cloudOcrAvailable: true,
      }),
    );
    expect(await fetchOrganization("fr-CA")).toMatchObject({ cloudOcr: true, cloudOcrAvailable: true });
  });

  it("hybrid OCR: the owner allows and stops cloud OCR; a refusal keeps the core's message", async () => {
    const { setCloudOcrAction } = await import("@/features/organization/server/organization.actions");
    const fetcher = answer(200, { id: "o1", name: "Gestion Fictive", role: "OWNER", cloudOcr: true });
    vi.stubGlobal("fetch", fetcher);

    expect(await setCloudOcrAction(undefined, form({ allowed: "true" }))).toEqual({ status: "saved", allowed: true });
    expect(sentBody(fetcher)).toEqual({ allowed: true });
    expect(String((fetcher.mock.calls[0] as unknown as [string])[0])).toContain("/actions/set-cloud-ocr");
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/settings/organization", "page");
    expect(await setCloudOcrAction(undefined, form({ allowed: "false" }))).toEqual({ status: "saved", allowed: false });
    expect(sentBody(fetcher, 1)).toEqual({ allowed: false });

    vi.stubGlobal("fetch", answer(403, { code: "portfolio.organization.cloud_ocr_owner_only", message: "Seul." }));
    expect(await setCloudOcrAction(undefined, form({ allowed: "true" }))).toMatchObject({
      status: "refused",
      allowed: true,
    });
  });

  it("renames with a valid name only", async () => {
    const { renameOrganizationAction } = await import("@/features/organization/server/organization.actions");
    const fetcher = answer(200, { id: "o1", name: "Nouveau", role: "OWNER" });
    vi.stubGlobal("fetch", fetcher);

    expect(await renameOrganizationAction(undefined, form({ name: "Nouveau" }))).toEqual({ status: "saved" });
    expect(sentBody(fetcher)).toEqual({ name: "Nouveau" });
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/settings/organization", "page");
    expect(await renameOrganizationAction(undefined, form({ name: " " }))).toEqual({ status: "invalid" });
    expect(await renameOrganizationAction(undefined, new FormData())).toEqual({ status: "invalid" });

    vi.stubGlobal("fetch", answer(403, { code: "auth.forbidden" }));
    expect(await renameOrganizationAction(undefined, form({ name: "Autre" }))).toMatchObject({ status: "refused" });
  });

  it("invites a co-owner by email and says until when the link works (FR-PORT-01 BR-15)", async () => {
    const { inviteCoOwnerAction } = await import("@/features/organization/server/organization.actions");
    const fetcher = answer(201, { id: "i1", email: "conjoint@example.test", expiresAt: "2026-12-05T12:00:00Z" });
    vi.stubGlobal("fetch", fetcher);
    expect(await inviteCoOwnerAction(undefined, form({ email: " conjoint@example.test " }))).toEqual({
      status: "sent",
      email: "conjoint@example.test",
      expiresAt: "2026-12-05T12:00:00Z",
    });
    expect(sentBody(fetcher)).toEqual({ email: "conjoint@example.test" });
    vi.stubGlobal("fetch", answer(201, { odd: true }));
    expect(await inviteCoOwnerAction(undefined, form({ email: "a@example.test" }))).toMatchObject({
      status: "sent",
      expiresAt: undefined,
    });
    expect(await inviteCoOwnerAction(undefined, form({ email: "not-an-email" }))).toEqual({ status: "invalid" });
    expect(await inviteCoOwnerAction(undefined, new FormData())).toEqual({ status: "invalid" });
    vi.stubGlobal("fetch", answer(403, { code: "identity.invitation.owner_only" }));
    expect(await inviteCoOwnerAction(undefined, form({ email: "a@example.test" }))).toMatchObject({
      status: "refused",
    });
  });

  it("joins with a valid link only, and says why a link no longer works", async () => {
    const { acceptCoOwnerInvitationAction } = await import("@/features/organization/server/organization.actions");
    const token = "a".repeat(43);
    vi.stubGlobal("fetch", answer(200, { personId: "p1", displayName: "Lou", role: "CO_OWNER" }));
    expect(await acceptCoOwnerInvitationAction(token)).toEqual({ status: "joined" });
    expect(redirect).toHaveBeenCalledWith({ href: "/settings/organization", locale: "fr-CA" });
    expect(await acceptCoOwnerInvitationAction("short")).toEqual({ status: "invalid" });
    vi.stubGlobal("fetch", answer(410, { code: "identity.invitation.expired" }));
    expect(await acceptCoOwnerInvitationAction(token)).toMatchObject({ status: "refused", reason: "expired" });
    vi.stubGlobal("fetch", answer(404, { code: "identity.invitation.not_found" }));
    expect(await acceptCoOwnerInvitationAction(token)).toMatchObject({ status: "refused", reason: "notFound" });
    vi.stubGlobal("fetch", answer(422, { code: "identity.invitation.other" }));
    expect(await acceptCoOwnerInvitationAction(token)).toMatchObject({ status: "refused", reason: undefined });
  });
});
