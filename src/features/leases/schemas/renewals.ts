import type { RenewalWindow } from "@/features/arrears/schemas/arrears.schema";

/** Where a lease stands against the landlord's notice window on a given day (FR-REN-01). */
export type RenewalStatus = "open" | "upcoming" | "passed" | "dateRequired";

/** Today's date in Québec, as the backend's rule packs count days (ISO yyyy-mm-dd). */
export function quebecToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(now);
}

/** Inclusive on both ends, like RenewalWindows in the backend. */
export function renewalStatus(window: RenewalWindow, today: string): RenewalStatus {
  const start = window.landlordWindowStart;
  const end = window.landlordWindowEnd;
  if (window.dateRequired || !start || !end) return "dateRequired";
  if (today < start) return "upcoming";
  if (today > end) return "passed";
  return "open";
}

export type RenewalRow = RenewalWindow & { status: RenewalStatus };

const ORDER: Record<RenewalStatus, number> = { open: 0, upcoming: 1, dateRequired: 2, passed: 3 };

/**
 * The renewals worth showing a landlord: windows open now first, then those coming (soonest first), then leases
 * without a term end that need a proposed date. Windows already closed are left out.
 */
export function upcomingRenewals(items: RenewalWindow[], today: string): RenewalRow[] {
  return items
    .map((item) => ({ ...item, status: renewalStatus(item, today) }))
    .filter((row) => row.status !== "passed")
    .sort(
      (a, b) =>
        ORDER[a.status] - ORDER[b.status] ||
        (a.landlordWindowStart ?? "").localeCompare(b.landlordWindowStart ?? "") ||
        `${a.buildingCode} ${a.unitLabel}`.localeCompare(`${b.buildingCode} ${b.unitLabel}`),
    );
}
