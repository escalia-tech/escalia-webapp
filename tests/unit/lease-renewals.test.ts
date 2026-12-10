import { describe, expect, it } from "vitest";

import { type RenewalWindow, renewalCalendarSchema } from "@/features/arrears/schemas/arrears.schema";
import { quebecToday, renewalStatus, upcomingRenewals } from "@/features/leases/schemas/renewals";

function lease(
  id: string,
  start: string | null,
  end: string | null,
  extra: Partial<RenewalWindow> = {},
): RenewalWindow {
  return {
    leaseId: `00000000-0000-4000-8000-00000000000${id}`,
    unitId: `00000000-0000-4000-8000-00000000010${id}`,
    buildingCode: "B1",
    unitLabel: `10${id}`,
    termEnd: "2026-06-30",
    termKind: "FIXED_12_MONTHS_OR_MORE",
    landlordWindowStart: start,
    landlordWindowEnd: end,
    dateRequired: false,
    packVersion: "2026.1",
    computation: [],
    ...extra,
  };
}

describe("FR-REN-01: renewal windows on the leases page", () => {
  it("counts both ends of the window as open (AC-5: January 1 to March 31)", () => {
    const window = lease("1", "2026-01-01", "2026-03-31");
    expect(renewalStatus(window, "2025-12-31")).toBe("upcoming");
    expect(renewalStatus(window, "2026-01-01")).toBe("open");
    expect(renewalStatus(window, "2026-03-31")).toBe("open");
    expect(renewalStatus(window, "2026-04-01")).toBe("passed");
  });

  it("asks for a date when the lease has no window", () => {
    expect(renewalStatus(lease("2", null, null, { termKind: "INDETERMINATE", termEnd: null }), "2026-02-01")).toBe(
      "dateRequired",
    );
    expect(renewalStatus(lease("3", "2026-01-01", "2026-03-31", { dateRequired: true }), "2026-02-01")).toBe(
      "dateRequired",
    );
  });

  it("puts open windows first, then the soonest, then dates to give, and drops closed windows", () => {
    const rows = upcomingRenewals(
      [
        lease("1", "2026-05-01", "2026-07-31"),
        lease("2", null, null, { dateRequired: true }),
        lease("3", "2026-01-01", "2026-03-31"),
        lease("4", "2025-10-01", "2025-12-31"),
        lease("5", "2026-04-01", "2026-06-30"),
      ],
      "2026-02-15",
    );
    expect(rows.map((row) => [row.unitLabel, row.status])).toEqual([
      ["103", "open"],
      ["105", "upcoming"],
      ["101", "upcoming"],
      ["102", "dateRequired"],
    ]);
  });

  it("uses the Québec calendar day", () => {
    expect(quebecToday(new Date("2026-01-01T03:00:00Z"))).toBe("2025-12-31");
    expect(quebecToday(new Date("2026-01-01T06:00:00Z"))).toBe("2026-01-01");
  });
});

describe("FR-REN-01: the calendar as the core sends it (renewals.yaml)", () => {
  it("reads each computation step with its operation and amount", () => {
    const parsed = renewalCalendarSchema.safeParse({
      items: [
        {
          ...lease("4", "2026-12-29", "2027-03-28"),
          computation: [
            { ruleKey: "renewal.effective_date", operation: "ADD_DAYS", amount: 1, date: "2027-06-29" },
            {
              ruleKey: "renewal.notice_window.12_months_or_more",
              operation: "SUBTRACT_MONTHS",
              amount: 6,
              date: "2026-12-29",
            },
          ],
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });
});
