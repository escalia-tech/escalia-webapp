import { z } from "zod";

const money = z.object({ amountCents: z.number().int().nullable().optional(), currency: z.literal("CAD") });

/** One year of a building's anonymized leases (`AnonymizedYear` of the core): totals, never a lease (FR-PRIV-01 BR-6). */
export const anonymizedYearSchema = z.object({
  year: z.number().int(),
  leases: z.number().int(),
  rentDue: money,
  rentReceived: money,
});

export const anonymizedTotalsSchema = z.object({ years: z.array(anonymizedYearSchema) });
export type AnonymizedTotals = z.infer<typeof anonymizedTotalsSchema>;
