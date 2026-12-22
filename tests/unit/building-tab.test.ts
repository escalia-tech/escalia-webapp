import { describe, expect, it } from "vitest";

import { buildingTab } from "@/features/portfolio/components/building-tab";

describe("building tab URLs", () => {
  it("FR-PORT-01 AC-17: opens the building-filtered lease list for ?tab=baux", () => {
    expect(buildingTab("baux")).toBe("leases");
    expect(buildingTab("leases")).toBe("leases");
    expect(buildingTab("unknown")).toBe("overview");
  });
});
