import { z } from "zod";

/** The dashboard page of escalia-bff (`DashboardPage` in `pages.yaml`). The BFF owns this shape. */
/** The steps of the "Configurer Escalia" checklist, in order (FR-PORT-05 BR-1). */
export const SETUP_STEPS = ["PROFILE", "BUILDING", "DEPOSIT_EMAIL", "LEASE", "INVITATION", "FIRST_PAYMENT"] as const;
export type SetupStepCode = (typeof SETUP_STEPS)[number];

export const dashboardPageSchema = z.object({
  buildingCount: z.number().int().nullish(),
  unitCount: z.number().int().nullish(),
  inForceLeaseCount: z.number().int().nullish(),
  unitsByBuilding: z.array(z.object({ id: z.string(), name: z.string(), unitCount: z.number().int() })),
  monthly: z.array(
    z.object({ month: z.string().regex(/^\d{4}-\d{2}$/), dueCents: z.number().int(), receivedCents: z.number().int() }),
  ),
  receivableCents: z.number().int(),
  creditCents: z.number().int(),
  ageing: z.object({
    currentCents: z.number().int(),
    days1to7Cents: z.number().int(),
    days8to21Cents: z.number().int(),
    days22PlusCents: z.number().int(),
  }),
  occupiedUnitCount: z.number().int().nullish(),
  endingSoon: z
    .object({
      within60: z.number().int(),
      within90: z.number().int(),
      next: z.array(
        z.object({
          leaseId: z.uuid().optional(),
          buildingName: z.string(),
          unitLabel: z.string(),
          endDate: z.string(),
          daysLeft: z.number().int(),
        }),
      ),
    })
    .nullish(),
  waiting: z
    .object({ outForSignature: z.number().int(), invitationsPending: z.number().int(), neverInvited: z.number().int() })
    .nullish(),
  vacantUnits: z.array(
    z.object({
      unitId: z.uuid().optional(),
      buildingName: z.string(),
      unitLabel: z.string(),
      daysVacant: z.number().int().nullish(),
      lastRentCents: z.number().int().nullish(),
    }),
  ),
  rent: z
    .object({ actualCents: z.number().int(), vacancyCents: z.number().int(), unitsWithoutKnownRent: z.number().int() })
    .nullish(),
  setup: z
    .object({
      steps: z.array(z.object({ code: z.enum(SETUP_STEPS), state: z.enum(["DONE", "SKIPPED", "TODO"]) })),
      done: z.number().int(),
      next: z.string().nullish(),
      dismissed: z.boolean(),
      allDone: z.boolean(),
    })
    .nullish(),
  unavailable: z.array(z.enum(["buildings", "leases", "ledgers"])),
});
export type DashboardPage = z.infer<typeof dashboardPageSchema>;
