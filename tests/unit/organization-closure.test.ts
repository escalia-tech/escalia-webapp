import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
vi.mock("@/i18n/navigation", () => ({ redirect: vi.fn() }));

const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

const OPEN = {
  state: "OPEN",
  available: true,
  canClose: true,
  canReopen: false,
  graceDays: 30,
  renterDays: 7,
  blockers: [],
  counts: { buildings: 1, units: 2, members: 1, renters: 0, documents: 3 },
};
const CLOSED = {
  ...OPEN,
  state: "CLOSED",
  canClose: false,
  canReopen: true,
  closedAt: "2026-12-28T12:00:00Z",
  graceEndsAt: "2027-01-27T12:00:00Z",
  readableUntil: "2027-01-04T12:00:00Z",
  closedBy: "OWNER",
};

describe("organization closure (FR-PORT-07)", () => {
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

  it("the name confirms when it is the organization's, spaces and case forgiven, never empty", async () => {
    const { isNameTyped } = await import("@/features/organization/schemas/organization.schema");
    expect(isNameTyped("  gestion fictive ", "Gestion Fictive")).toBe(true);
    expect(isNameTyped("Gestion", "Gestion Fictive")).toBe(false);
    expect(isNameTyped("  ", "  ")).toBe(false);
  });

  it("reads the preview from the closure page", async () => {
    const { fetchOrganizationClosure } = await import("@/features/organization/server/organization.service");
    vi.stubGlobal("fetch", answer(200, OPEN));
    const closure = await fetchOrganizationClosure("fr-CA");
    expect(closure.canClose).toBe(true);
    expect(closure.counts.documents).toBe(3);
  });

  it("closes with the typed name, then the whole app reloads on the closed page", async () => {
    const { closeOrganizationAction } = await import("@/features/organization/server/organization.actions");
    const fetcher = answer(200, CLOSED);
    vi.stubGlobal("fetch", fetcher);
    const outcome = await closeOrganizationAction("Gestion Fictive");
    expect(outcome).toMatchObject({ status: "done", closure: { state: "CLOSED", closedBy: "OWNER" } });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(url)).toContain("/actions/close-organization");
    expect(JSON.parse(String(init.body))).toEqual({ name: "Gestion Fictive" });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("asks to sign in again, or shows the core's refusal, and reloads nothing", async () => {
    const { closeOrganizationAction } = await import("@/features/organization/server/organization.actions");
    vi.stubGlobal("fetch", answer(403, { code: "auth.reauthentication_required", detail: "Sign in again." }));
    expect(await closeOrganizationAction("Gestion Fictive")).toEqual({ status: "reauthenticate" });
    vi.stubGlobal("fetch", answer(409, { code: "organization.closure_blocked", detail: "Des baux sont en vigueur." }));
    const refused = await closeOrganizationAction("Gestion Fictive");
    expect(refused.status).toBe("refused");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("reopens during the grace period", async () => {
    const { reopenOrganizationAction } = await import("@/features/organization/server/organization.actions");
    const fetcher = answer(200, OPEN);
    vi.stubGlobal("fetch", fetcher);
    expect(await reopenOrganizationAction()).toMatchObject({ status: "done", closure: { state: "OPEN" } });
    expect(String((fetcher.mock.calls[0] as unknown as [string])[0])).toContain("/actions/reopen-organization");
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");

    revalidatePath.mockClear();
    vi.stubGlobal("fetch", answer(409, { code: "organization.grace_period_over", detail: "Trop tard." }));
    expect((await reopenOrganizationAction()).status).toBe("refused");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("the shell says when the organization the person works in is closed", async () => {
    const { closedOrganization } = await import("@/server/auth/shell");
    const shell = {
      user: { subject: "u", roles: [] },
      organizations: [
        { id: "o1", name: "Gestion Fictive", role: "OWNER", closed: true },
        { id: "o2", name: "Duplex", role: "VIEWER", closed: false },
      ],
      organizationId: "o1",
    };
    expect(closedOrganization(shell)).toEqual({ id: "o1", name: "Gestion Fictive" });
    expect(closedOrganization({ ...shell, organizationId: "o2" })).toBeNull();
    expect(closedOrganization(null)).toBeNull();
  });

  it("FR-PORT-01 BR-1: a new landlord with no organization is told to create one, not shown empty figures", async () => {
    const { withoutOrganization } = await import("@/server/auth/shell");
    const shell = { user: { subject: "u", roles: [] }, organizations: [] };
    expect(withoutOrganization(shell)).toBe(true);
    expect(
      withoutOrganization({ ...shell, organizations: [{ id: "o1", name: "Gestion", role: "OWNER", closed: false }] }),
    ).toBe(false);
    expect(withoutOrganization(null)).toBe(false);
  });
});
