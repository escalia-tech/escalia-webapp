import { describe, expect, it } from "vitest";

import type { RealFigures } from "@/features/dashboard/lib/dashboard-view";
import { todoItems } from "@/features/dashboard/lib/todo";

function figures(patch: Partial<RealFigures> = {}): RealFigures {
  return {
    occupancy: null,
    collectionPercent: null,
    arrears: {
      ageing: { currentCents: 0, days1to7Cents: 0, days8to21Cents: 0, days22PlusCents: 0 },
      receivableCents: 0,
      creditCents: 0,
      ledgersMissing: false,
    },
    endingSoon: { within60: 0, within90: 0, next: [] },
    waiting: { outForSignature: 0, invitationsPending: 0, neverInvited: 0 },
    vacantUnits: [],
    rent: null,
    ...patch,
  };
}

describe("the home page's to-do list", () => {
  it("is empty when nothing waits", () => {
    expect(todoItems(figures())).toEqual([]);
  });

  it("lists late rent first with the overdue total, current rent excluded", () => {
    const real = figures({
      arrears: {
        ageing: { currentCents: 90000, days1to7Cents: 1000, days8to21Cents: 2000, days22PlusCents: 3000 },
        receivableCents: 96000,
        creditCents: 0,
        ledgersMissing: false,
      },
      endingSoon: { within60: 2, within90: 3, next: [] },
    });
    expect(todoItems(real).map((item) => [item.key, item.count, item.cents])).toEqual([
      ["lateRent", 1, 6000],
      ["endingSoon", 2, undefined],
    ]);
    expect(todoItems(real)[0]?.href).toBe("/payments?late=true");
  });

  it("lists what waits on other people and the vacant units", () => {
    const items = todoItems(
      figures({
        waiting: { outForSignature: 1, invitationsPending: 2, neverInvited: 3 },
        vacantUnits: [{ buildingName: "A", unitLabel: "1", daysVacant: 4, lastRentCents: null }],
      }),
    );
    expect(items.map((item) => [item.key, item.count, item.href])).toEqual([
      ["outForSignature", 1, "/leases?status=OUT_FOR_SIGNATURE"],
      ["invitationsPending", 2, "/leases"],
      ["neverInvited", 3, "/leases"],
      ["vacant", 1, "/vacancies"],
    ]);
  });

  it("leaves out what the source could not give instead of calling it done", () => {
    const real = figures({
      endingSoon: null,
      waiting: null,
      arrears: {
        ageing: { currentCents: 0, days1to7Cents: 5000, days8to21Cents: 0, days22PlusCents: 0 },
        receivableCents: 5000,
        creditCents: 0,
        ledgersMissing: true,
      },
    });
    expect(todoItems(real)).toEqual([]);
  });
});
