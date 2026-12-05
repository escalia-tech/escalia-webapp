import type { LeasesByBuilding } from "@/features/leases/schemas/leases.schema";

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
