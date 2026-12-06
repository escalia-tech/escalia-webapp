import { z } from "zod";

const money = z.object({ amountCents: z.number().int().nullable(), currency: z.literal("CAD") });

export const unitFinancesSchema = z.object({
  leasesAvailable: z.boolean(),
  items: z.array(
    z.object({
      unitId: z.uuid(),
      leaseId: z.uuid(),
      leaseStatus: z.enum(["SIGNED", "ACTIVE", "RECORDED"]),
      tenants: z.array(z.string()),
      rent: money,
      balance: money,
    }),
  ),
});

export type UnitFinance = z.infer<typeof unitFinancesSchema>["items"][number];
