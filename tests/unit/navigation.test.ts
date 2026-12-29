import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { capabilitiesWith } from "@/config/capabilities";
import {
  ALL_NAV,
  CONFIG_NAV,
  can,
  homePath,
  isNavItemActive,
  MAIN_NAV,
  navAudience,
  navFor,
} from "@/config/navigation";

const keys = (items: { key: string }[]) => items.map((item) => item.key);

describe("menu by membership (page model section 4)", () => {
  it("shows an owner the landlord menu without the tenant's leases", () => {
    const menu = keys(navFor(MAIN_NAV, navAudience(["OWNER"])));
    expect(menu).toContain("leases");
    expect(menu).toContain("buildings");
    expect(menu).not.toContain("tenant");
    expect(keys(navFor(MAIN_NAV, navAudience(["CO_OWNER"])))).toEqual(menu);
  });

  it("shows a tenant, an occupant or a guarantor only their leases and the shared entries", () => {
    for (const role of ["TENANT", "OCCUPANT", "GUARANTOR"]) {
      // The rules page is the landlord's guide (FR-TEN-06): a renter reads "Mes droits" from their lease instead.
      expect(keys(navFor(MAIN_NAV, navAudience([role])))).toEqual(["tenant", "documents"]);
    }
  });

  it("shows both menus to someone who is both, and only the shared entries to anyone else", () => {
    const both = keys(navFor(MAIN_NAV, navAudience(["OWNER", "TENANT"])));
    expect(both).toContain("leases");
    expect(both).toContain("tenant");
    expect(keys(navFor(MAIN_NAV, navAudience(["APPLICANT"])))).toEqual([]);
    expect(keys(navFor(CONFIG_NAV, navAudience([])))).toEqual(["settings"]);
  });

  it("keeps the landlord menu when the roles are unknown (the labelled demo)", () => {
    expect(navAudience(null)).toEqual({ landlord: true, party: false });
  });

  it("marks the current section active, settings for any of its pages", () => {
    const leases = MAIN_NAV.find((item) => item.key === "leases");
    const settings = CONFIG_NAV.find((item) => item.key === "settings");
    if (!leases || !settings) throw new Error("menu entries missing");
    expect(isNavItemActive("/leases", leases)).toBe(true);
    expect(isNavItemActive("/leases/abc", leases)).toBe(true);
    expect(isNavItemActive("/leasesx", leases)).toBe(false);
    expect(isNavItemActive("/settings/organization", settings)).toBe(true);
    expect(isNavItemActive("/buildings", settings)).toBe(false);
  });

  it("keeps modules without a screen out of the menu until they are built", () => {
    const menu = keys(navFor(MAIN_NAV, navAudience(["OWNER"])));
    expect(menu).toContain("maintenance");
    expect(menu).not.toContain("reports");
    expect(menu).toContain("documents");
    expect(keys([...ALL_NAV])).toContain("reports");
  });

  it("ADR-0015: a member's menu follows the read flag of each area, whatever their role", () => {
    const organizations = [{ id: "o1", name: "Gestion", role: "MAINTENANCE" }];
    const maintenance = navAudience(["MAINTENANCE"], {
      organizations,
      organizationId: "o1",
      capabilities: capabilitiesWith("canReadBuildings", "canReadMaintenance", "canReadDocuments"),
    });
    expect(maintenance.landlord).toBe(true);
    expect(keys(navFor(MAIN_NAV, maintenance))).toEqual([
      "dashboard",
      "buildings",
      "maintenance",
      "documents",
      "rules",
    ]);
    expect(can(maintenance, "canReadLeases")).toBe(false);
    expect(maintenance.organizations).toEqual(organizations);

    const owner = navAudience(["OWNER"], {
      organizations,
      capabilities: capabilitiesWith("canReadBuildings", "canReadLeases"),
    });
    expect(owner.organizationId).toBeNull();
    expect(keys(navFor(MAIN_NAV, owner))).toEqual(["dashboard", "buildings", "leases", "rules"]);
  });

  it("a renter whose shell answered keeps their own leases and documents, without any organization", () => {
    const renter = navAudience(["TENANT"], { organizations: [], capabilities: null });
    expect(renter.landlord).toBe(false);
    expect(keys(navFor(MAIN_NAV, renter))).toEqual(["tenant", "documents"]);
    expect(can(navAudience(null), "canReadLeases")).toBe(true);
  });

  it("no longer lists the units and tenants placeholders", () => {
    expect(keys([...ALL_NAV])).not.toContain("units");
    expect(keys([...ALL_NAV])).not.toContain("tenants");
  });
});

vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => "ESCALIA_SESSION=x", get: () => undefined }),
}));

describe("fetchShellRoles", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

  it("reads the roles from the BFF shell, and gives up quietly when it cannot", async () => {
    const { fetchShellRoles } = await import("@/server/auth/shell");
    vi.stubGlobal("fetch", answer(200, { user: { subject: "landlord-1", roles: ["OWNER"] }, authMode: "dev" }));
    expect(await fetchShellRoles("fr-CA")).toEqual(["OWNER"]);
    vi.stubGlobal("fetch", answer(401, {}));
    expect(await fetchShellRoles("fr-CA")).toBeNull();
  });

  it("ADR-0015: reads the organizations, the current one and what the person may do there", async () => {
    const { fetchShell } = await import("@/server/auth/shell");
    vi.stubGlobal(
      "fetch",
      answer(200, {
        user: { subject: "viewer-1", roles: ["VIEWER"] },
        authMode: "dev",
        organizations: [{ id: "o1", name: "Gestion", role: "VIEWER" }],
        organizationId: "o1",
        role: "VIEWER",
        capabilities: capabilitiesWith("canReadBuildings"),
      }),
    );
    const shell = await fetchShell("fr-CA");
    expect(shell?.organizationId).toBe("o1");
    expect(shell?.capabilities?.canReadBuildings).toBe(true);
    expect(shell?.capabilities?.canEditLeases).toBe(false);
    expect(shell?.organizations).toHaveLength(1);
  });

  it("has no roles to read without a BFF", async () => {
    vi.stubEnv("ESCALIA_BFF_URL", "");
    const { fetchShellRoles } = await import("@/server/auth/shell");
    expect(await fetchShellRoles("fr-CA")).toBeNull();
  });
});

describe("homePath", () => {
  it("FR-DASH-01 AC-10: sends a tenant-only audience to the portal and other audiences to the dashboard", () => {
    expect(homePath(navAudience(["TENANT"]))).toBe("/tenant");
    expect(homePath(navAudience(["OWNER"]))).toBe("/dashboard");
    expect(homePath(navAudience(["OWNER", "TENANT"]))).toBe("/dashboard");
    expect(homePath(navAudience(null))).toBe("/dashboard");
  });
});
