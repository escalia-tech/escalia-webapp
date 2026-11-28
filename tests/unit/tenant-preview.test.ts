import { describe, expect, it } from "vitest";

import { previewLease, previewLedger } from "@/features/leases/lib/tenant-preview";
import type { Lease } from "@/features/leases/schemas/leases.schema";
import type { LeaseLedger } from "@/features/leases/schemas/ledger.schema";

const TENANT = "0197a000-0000-7000-8000-0000000000a1";
const OCCUPANT = "0197a000-0000-7000-8000-0000000000a2";
const GUARANTOR = "0197a000-0000-7000-8000-0000000000a3";

const lease = (status: Lease["status"]): Lease =>
  ({
    id: "lease-1",
    unitId: "unit-1",
    status,
    solidarity: "JOINT",
    solidaritySummary: { fr: "Conjoints", en: "Joint" },
    parties: [
      { personId: TENANT, role: "TENANT", legalName: "Alex Fictif", language: "fr", shareBasisPoints: 5000 },
      { personId: OCCUPANT, role: "OCCUPANT", legalName: "Kim Fictif", language: "fr" },
      { personId: GUARANTOR, role: "GUARANTOR", legalName: "Lou Fictif", language: "fr" },
    ],
  }) as unknown as Lease;

describe("Voir comme le locataire (FR-TEN-01 AC-9)", () => {
  it("shows a tenant of a lease in force their share and the solidarity summary", () => {
    expect(previewLease(lease("SIGNED"), TENANT)).toEqual({
      leaseId: "lease-1",
      unitId: "unit-1",
      role: "TENANT",
      status: "SIGNED",
      access: "ACTIVE",
      solidaritySummary: { fr: "Conjoints", en: "Joint" },
      shareBasisPoints: 5000,
    });
  });

  it("keeps the terms back before the lease is in force, and from occupants and guarantors", () => {
    expect(previewLease(lease("DRAFT"), TENANT)).toMatchObject({
      access: "PENDING",
      solidaritySummary: null,
      shareBasisPoints: null,
    });
    expect(previewLease(lease("RECORDED"), OCCUPANT)).toMatchObject({ role: "OCCUPANT", shareBasisPoints: null });
    expect(previewLease(lease("ACTIVE"), GUARANTOR)).toMatchObject({ role: "GUARANTOR", solidaritySummary: null });
    const noShare = lease("SIGNED");
    noShare.parties[0] = { ...noShare.parties[0], shareBasisPoints: undefined };
    expect(previewLease(noShare, TENANT)?.shareBasisPoints).toBeNull();
  });

  it("shows nothing for someone who is not on the lease", () => {
    expect(previewLease(lease("SIGNED"), "someone-else")).toBeNull();
  });

  it("gives tenants and guarantors the statement without the landlord's details, and occupants none", () => {
    const ledger = {
      leaseId: "lease-1",
      balanceCents: 50_000,
      creditCents: 0,
      ageing: { currentCents: 0, days1to7Cents: 0, days8to21Cents: 0, days22PlusCents: 0 },
      blocked: false,
      entries: [
        {
          id: "e1",
          type: "RENT_CHARGE",
          effectiveOn: "2027-01-01",
          postedAt: "2027-01-01T05:00:00Z",
          description: { fr: "Loyer", en: "Rent" },
          reason: "internal note",
          chargeCents: 100_000,
          paymentCents: 0,
          balanceCents: 100_000,
          reversed: false,
        },
        {
          id: "e2",
          type: "REVERSAL",
          effectiveOn: "2027-01-02",
          postedAt: "2027-01-02T05:00:00Z",
          description: { fr: "Correction", en: "Correction" },
          chargeCents: 0,
          paymentCents: 50_000,
          balanceCents: 50_000,
          reversed: false,
          reverses: "e1",
        },
      ],
    } as unknown as LeaseLedger;
    const view = previewLedger(ledger, "TENANT");
    expect(view?.role).toBe("TENANT");
    expect(view?.balanceCents).toBe(50_000);
    expect(view?.entries.map((entry) => entry.correction)).toEqual([false, true]);
    expect(Object.keys(view?.entries[0] ?? {})).not.toContain("reason");
    expect(previewLedger(ledger, "GUARANTOR")?.role).toBe("GUARANTOR");
    expect(previewLedger(ledger, "OCCUPANT")).toBeNull();
  });
});
