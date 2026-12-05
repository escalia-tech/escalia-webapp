import type { Lease } from "./leases.schema";

/** The five headed sections of the lease page, in reading order (UX audit PR-6). */
export const LEASE_SECTIONS = ["parties", "signature", "money", "communication", "settings"] as const;
export type LeaseSection = (typeof LEASE_SECTIONS)[number];

export type LeaseNextAction = { key: "terms" | "send" | "follow" | "invite" | "payment"; section: LeaseSection };

/** The one next step the lease's status calls for, shown as the page's primary button; none once it is over. */
export function leaseNextAction(status: Lease["status"]): LeaseNextAction | null {
  switch (status) {
    case "DRAFT":
      return { key: "terms", section: "parties" };
    case "READY":
      return { key: "send", section: "signature" };
    case "OUT_FOR_SIGNATURE":
      return { key: "follow", section: "signature" };
    case "SIGNED":
      return { key: "invite", section: "communication" };
    case "ACTIVE":
    case "RECORDED":
      return { key: "payment", section: "money" };
    default:
      return null;
  }
}

/** The names on the lease who answer for the rent, in the order they were entered. */
export function leaseTenants(lease: Pick<Lease, "parties">): string[] {
  return lease.parties.filter((one) => one.role === "TENANT").map((one) => one.legalName);
}
