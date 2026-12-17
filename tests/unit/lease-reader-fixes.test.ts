import { describe, expect, it } from "vitest";

import en from "@/../messages/en-CA/imports.json";
import fr from "@/../messages/fr-CA/imports.json";
import { checkKey, isFieldPath, REVIEW_GROUPS } from "@/features/imports/schemas/lease-batches.schema";
import { formatRooms, leaseFormSchema, parseRooms } from "@/features/leases/schemas/tal-form.schema";

describe('P5: rooms as Quebec writes them, "4 1/2"', () => {
  it("reads 4 1/2, 4½, 4,5 and 4.5 as 4.5, a whole number as itself, and refuses anything else", () => {
    for (const written of ["4 1/2", "4½", "4,5", "4.5", " 4 1/2 "]) expect(parseRooms(written)).toBe(4.5);
    expect(parseRooms("3")).toBe(3);
    expect(parseRooms("12 1/2")).toBe(12.5);
    for (const wrong of ["beaucoup", "0", "31", "4 1/3", "4.25", ""]) expect(parseRooms(wrong)).toBeNull();
  });

  it('shows 4.5 as "4 1/2" and 4 as "4", and the lease takes half rooms', () => {
    expect(formatRooms(4.5)).toBe("4 1/2");
    expect(formatRooms(4)).toBe("4");
    expect(leaseFormSchema.shape.dwelling.unwrap().unwrap().shape.rooms.safeParse(4.5).success).toBe(true);
  });
});

describe("P7, P4: the first payment date and the same-building question in the review", () => {
  it("reviews the first payment date with the term, and answers the same-building question apart", () => {
    expect(isFieldPath("first_payment_date")).toBe(true);
    expect(isFieldPath("same_building")).toBe(true);
    const term = REVIEW_GROUPS.find((group) => group.key === "term");
    expect(term?.paths).toContain("first_payment_date");
    expect(REVIEW_GROUPS.flatMap((group) => group.paths as readonly string[])).not.toContain("same_building");
    expect(checkKey({ code: "same_building" })).toBe("checks.same_building");
  });

  it("asks the question in French and English, and names the other lease's tenant", () => {
    expect(fr.leases.checks.same_building).toContain("{tenant}");
    expect(en.leases.checks.same_building).toContain("{tenant}");
    expect(fr.leases.fields.first_payment_date).toBe("Date du premier paiement");
    expect(en.leases.sameBuilding.yes).toBeTruthy();
    expect(fr.leases.sameBuilding.no).toBeTruthy();
  });
});
