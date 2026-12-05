import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchLease = vi.fn();
const fetchUnit = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("react", () => ({ cache: <T>(fn: T) => fn }));
vi.mock("@/features/leases/server/leases.service", () => ({ fetchLease: (...args: unknown[]) => fetchLease(...args) }));
vi.mock("@/features/portfolio/server/unit.service", () => ({ fetchUnit: (...args: unknown[]) => fetchUnit(...args) }));

const { fetchLeaseWithPlace } = await import("@/features/leases/server/lease-place");

describe("fetchLeaseWithPlace", () => {
  beforeEach(() => {
    fetchLease.mockResolvedValue({ id: "l1", unitId: "u1" });
  });

  it("names the unit and its building", async () => {
    fetchUnit.mockResolvedValue({ label: "4B", buildingName: "1234 rue Fleury" });
    await expect(fetchLeaseWithPlace("l1", "fr-CA")).resolves.toEqual({
      lease: { id: "l1", unitId: "u1" },
      place: "4B, 1234 rue Fleury",
    });
    expect(fetchUnit).toHaveBeenCalledWith("u1", "fr-CA");
  });

  it("still gives the lease when the unit cannot be read", async () => {
    fetchUnit.mockRejectedValue(new Error("down"));
    await expect(fetchLeaseWithPlace("l1", "fr-CA")).resolves.toEqual({
      lease: { id: "l1", unitId: "u1" },
      place: undefined,
    });
  });
});
