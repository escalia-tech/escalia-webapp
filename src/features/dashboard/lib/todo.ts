import type { RealFigures } from "./dashboard-view";

/** What needs the landlord first (FR-DASH-01): each entry names the screen where it is dealt with. */
export type TodoKey = "lateRent" | "endingSoon" | "outForSignature" | "invitationsPending" | "neverInvited" | "vacant";

export interface TodoItem {
  key: TodoKey;
  /** How many things wait (units, leases, invitations); for late rent, the amount is `cents` and this is 1. */
  count: number;
  cents?: number;
  href: `/${string}`;
}

/**
 * The "To do" block of the home page, most urgent first. It only lists what is known and non-zero: a figure the
 * source could not give (null) is left out rather than shown as nothing to do, and an empty list means all caught up.
 */
export function todoItems(real: RealFigures): TodoItem[] {
  const { ageing } = real.arrears;
  const lateCents = real.arrears.ledgersMissing
    ? 0
    : ageing.days1to7Cents + ageing.days8to21Cents + ageing.days22PlusCents;
  const items: TodoItem[] = [];
  if (lateCents > 0) items.push({ key: "lateRent", count: 1, cents: lateCents, href: "/payments?late=true" });
  if (real.endingSoon && real.endingSoon.within60 > 0)
    items.push({ key: "endingSoon", count: real.endingSoon.within60, href: "/leases" });
  if (real.waiting && real.waiting.outForSignature > 0)
    items.push({
      key: "outForSignature",
      count: real.waiting.outForSignature,
      href: "/leases?status=OUT_FOR_SIGNATURE",
    });
  if (real.waiting && real.waiting.invitationsPending > 0)
    items.push({ key: "invitationsPending", count: real.waiting.invitationsPending, href: "/leases" });
  if (real.waiting && real.waiting.neverInvited > 0)
    items.push({ key: "neverInvited", count: real.waiting.neverInvited, href: "/leases" });
  if (real.vacantUnits.length > 0) items.push({ key: "vacant", count: real.vacantUnits.length, href: "/vacancies" });
  return items;
}
