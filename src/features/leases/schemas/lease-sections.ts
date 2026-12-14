import type { Lease } from "./leases.schema";

/** The five headed sections of the lease page, in reading order (UX audit PR-6). */
export const LEASE_SECTIONS = ["parties", "signature", "money", "communication", "settings"] as const;
export type LeaseSection = (typeof LEASE_SECTIONS)[number];

/** A section-bar jump must expose a collapsed section before the browser scrolls to it. */
export function expandLeaseSectionTarget(element: HTMLElement | null): void {
  if (element?.tagName === "DETAILS" && "open" in element) {
    (element as HTMLDetailsElement).open = true;
  }
}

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

/**
 * Whether a section opens by itself on this lease (UX audit: A6). Parties and signature are the work of a draft and of
 * a lease waiting for signature; once it is signed or running they are kept, closed, under their heading. The money,
 * communication and settings sections stay open: they are used every month.
 */
export function leaseSectionOpen(status: Lease["status"], section: LeaseSection): boolean {
  if (section === "money" || section === "communication" || section === "settings") return true;
  if (status === "DRAFT" || status === "READY") return true;
  // An imported lease waits for its signatures to be confirmed, and that panel lives in parties.
  if (status === "RECORDED" && section === "parties") return true;
  return status === "OUT_FOR_SIGNATURE" && section === "signature";
}
