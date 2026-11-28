import type { Lease, TenantLease } from "../schemas/leases.schema";
import type { LeaseLedger, TenantLedger } from "../schemas/ledger.schema";

/** The lease is in force for its parties once signed, active or recorded (core `TenantService.view`). */
const IN_FORCE = new Set(["SIGNED", "ACTIVE", "RECORDED"]);

/**
 * FR-TEN-01 AC-9, "Voir comme le locataire": what one party of the lease sees of it, built from the landlord's own
 * lease page, with the core's rules (the solidarity summary and the share only for a tenant of a lease in force).
 * Null when the person is not a party of this lease.
 */
export function previewLease(lease: Lease, personId: string): TenantLease | null {
  const party = lease.parties.find((one) => one.personId === personId);
  if (!party) return null;
  const active = IN_FORCE.has(lease.status);
  const terms = active && party.role === "TENANT";
  return {
    leaseId: lease.id,
    unitId: lease.unitId,
    role: party.role,
    status: lease.status,
    access: active ? "ACTIVE" : "PENDING",
    solidaritySummary: terms ? lease.solidaritySummary : null,
    shareBasisPoints: terms ? (party.shareBasisPoints ?? null) : null,
  };
}

/**
 * The statement a tenant or a guarantor reads: the same lines and amounts, without who posted them, why, or the
 * landlord's tools. Occupants have no ledger (core `PartyLedgerService`), so none is shown for them.
 */
export function previewLedger(ledger: LeaseLedger, role: TenantLease["role"]): TenantLedger | null {
  if (role === "OCCUPANT") return null;
  return {
    leaseId: ledger.leaseId,
    role,
    balanceCents: ledger.balanceCents,
    creditCents: ledger.creditCents,
    entries: ledger.entries.map((entry) => ({
      id: entry.id,
      type: entry.type,
      effectiveOn: entry.effectiveOn,
      description: entry.description,
      chargeCents: entry.chargeCents,
      paymentCents: entry.paymentCents,
      balanceCents: entry.balanceCents,
      correction: Boolean(entry.reverses),
    })),
  };
}
