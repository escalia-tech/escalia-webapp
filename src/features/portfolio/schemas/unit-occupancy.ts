import type { LeasesByBuilding } from "@/features/leases/schemas/leases.schema";

import type { UnitFinance } from "./unit-finances";

/** The statuses under which someone lives in the unit. */
const IN_FORCE = new Set(["SIGNED", "ACTIVE", "RECORDED"]);

export interface UnitOccupancy {
  occupied: boolean;
  tenants: string[];
  leaseId: string | undefined;
}

/**
 * Who lives in each unit of a building, from the leases by building (UX audit PR-8): a unit with a lease in force is
 * occupied by that lease's tenants; any other unit is vacant. No new BFF field is needed.
 */
export function unitOccupancy(buildingId: string, groups: LeasesByBuilding): Map<string, UnitOccupancy> {
  const occupancy = new Map<string, UnitOccupancy>();
  const leases = groups.find((group) => group.buildingId === buildingId)?.leases ?? [];
  for (const lease of leases) {
    if (IN_FORCE.has(lease.status)) {
      occupancy.set(lease.unitId, { occupied: true, tenants: lease.tenants, leaseId: lease.id });
    }
  }
  return occupancy;
}

/** Builds occupancy from the finance response only when its lease source is explicitly available. */
export function unitOccupancyFromFinances(
  finances: { leasesAvailable: boolean; items: UnitFinance[] } | undefined,
): Map<string, UnitOccupancy> | undefined {
  if (!finances?.leasesAvailable) return undefined;

  return new Map(
    finances.items
      .filter((item) => IN_FORCE.has(item.leaseStatus))
      .map((item) => [item.unitId, { occupied: true, tenants: item.tenants, leaseId: item.leaseId }]),
  );
}
