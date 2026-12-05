import { describe, expect, it } from "vitest";

import { homeAddress, parseTenantTab, tenantTabs } from "@/features/leases/schemas/tenant-tabs";

describe("tenant tabs", () => {
  it("gives a tenant the five views of BR-15 and an occupant only theirs", () => {
    expect(tenantTabs("TENANT")).toEqual(["home", "lease", "payments", "documents", "rules"]);
    expect(tenantTabs("OCCUPANT")).toEqual(["home", "documents", "rules"]);
  });

  it("reads the view from the address and falls back to Mon logement", () => {
    expect(parseTenantTab("payments", "TENANT")).toBe("payments");
    expect(parseTenantTab(["documents", "lease"], "TENANT")).toBe("documents");
    expect(parseTenantTab(undefined, "TENANT")).toBe("home");
    expect(parseTenantTab("nope", "TENANT")).toBe("home");
    expect(parseTenantTab("payments", "OCCUPANT")).toBe("home");
  });

  it("writes the address the tenant recognizes", () => {
    expect(homeAddress({ unitLabel: "4B", street: "1234 rue Fleury", city: "Montréal" })).toBe(
      "4B, 1234 rue Fleury, Montréal",
    );
  });
});
