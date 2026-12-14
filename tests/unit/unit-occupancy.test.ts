import { describe, expect, it } from "vitest";

import { unitOccupancy, unitOccupancyFromFinances } from "@/features/portfolio/schemas/unit-occupancy";

const lease = (id: string, unitId: string, status: string, tenants: string[] = []) =>
  ({ id, unitId, unitLabel: unitId, status, tenants }) as never;

describe("unitOccupancy", () => {
  it("marks the units with a lease in force as occupied by its tenants", () => {
    const groups = [
      {
        buildingId: "b1",
        code: "B1",
        displayName: "Fleury",
        leases: [
          lease("l1", "u1", "ACTIVE", ["Ana Roy"]),
          lease("l2", "u2", "DRAFT"),
          lease("l3", "u3", "RECORDED", ["Paul Gagnon"]),
          lease("l4", "u4", "SIGNED"),
        ],
      },
      { buildingId: "b2", code: "B2", displayName: "Other", leases: [lease("l9", "u9", "ACTIVE")] },
    ];
    const occupancy = unitOccupancy("b1", groups);
    expect(occupancy.get("u1")).toEqual({ occupied: true, tenants: ["Ana Roy"], leaseId: "l1" });
    expect(occupancy.get("u2")).toBeUndefined();
    expect(occupancy.get("u3")?.occupied).toBe(true);
    expect(occupancy.get("u4")?.leaseId).toBe("l4");
    expect(occupancy.has("u9")).toBe(false);
  });

  it("knows nothing of a building without leases", () => {
    expect(unitOccupancy("b3", []).size).toBe(0);
  });

  it("does not infer vacant units when the finance response says lease data is unavailable", () => {
    expect(unitOccupancyFromFinances({ leasesAvailable: false, items: [] })).toBeUndefined();
  });

  it("treats an available empty lease list as confirmed vacancy", () => {
    expect(unitOccupancyFromFinances({ leasesAvailable: true, items: [] })?.size).toBe(0);
  });

  it("maps in-force finance leases to occupancy", () => {
    const occupancy = unitOccupancyFromFinances({
      leasesAvailable: true,
      items: [
        {
          unitId: "u1",
          leaseId: "l1",
          leaseStatus: "ACTIVE",
          tenants: ["Ana Roy"],
          rent: { amountCents: 100_000, currency: "CAD" },
          balance: { amountCents: 0, currency: "CAD" },
        },
      ],
    });

    expect(occupancy?.get("u1")).toEqual({ occupied: true, tenants: ["Ana Roy"], leaseId: "l1" });
  });
});
