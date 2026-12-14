import { describe, expect, it } from "vitest";

import {
  expandLeaseSectionTarget,
  LEASE_SECTIONS,
  leaseNextAction,
  leaseTenants,
} from "@/features/leases/schemas/lease-sections";

describe("lease sections", () => {
  it("lists the five sections in reading order", () => {
    expect(LEASE_SECTIONS).toEqual(["parties", "signature", "money", "communication", "settings"]);
  });

  it.each([
    ["DRAFT", { key: "terms", section: "parties" }],
    ["READY", { key: "send", section: "signature" }],
    ["OUT_FOR_SIGNATURE", { key: "follow", section: "signature" }],
    ["SIGNED", { key: "invite", section: "communication" }],
    ["ACTIVE", { key: "payment", section: "money" }],
    ["RECORDED", { key: "payment", section: "money" }],
    ["ENDED", null],
    ["CANCELLED", null],
  ] as const)("gives %s its one next step", (status, expected) => {
    expect(leaseNextAction(status)).toEqual(expected);
  });

  it("names the tenants only", () => {
    const parties = [
      { role: "TENANT", legalName: "Ana Roy" },
      { role: "OCCUPANT", legalName: "Léo Roy" },
      { role: "TENANT", legalName: "Paul Gagnon" },
    ];
    expect(leaseTenants({ parties } as never)).toEqual(["Ana Roy", "Paul Gagnon"]);
  });

  it("expands a collapsed section target before following its anchor", () => {
    const details = { tagName: "DETAILS", open: false } as HTMLElement & { open: boolean };
    const section = { tagName: "SECTION" } as HTMLElement;

    expandLeaseSectionTarget(details);
    expandLeaseSectionTarget(section);
    expandLeaseSectionTarget(null);

    expect(details.open).toBe(true);
  });
});
