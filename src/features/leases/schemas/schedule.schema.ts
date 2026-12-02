import { z } from "zod";

export const SCHEDULE_LINE_TYPES = ["RENT", "PARKING", "SERVICE"] as const;
export const SCHEDULE_LINE_STATES = ["PLANNED", "POSTED", "CANCELLED"] as const;

/** How a prorated line was computed: rent × days / days in that month (FR-LEDG-02 BR-10). */
export const prorationSchema = z.object({
  rentCents: z.number().int(),
  days: z.number().int(),
  daysInMonth: z.number().int(),
});
export type Proration = z.infer<typeof prorationSchema>;

/** One period of the rent schedule (`ScheduleLine` of the core). */
export const scheduleLineSchema = z.object({
  id: z.string(),
  type: z.enum(SCHEDULE_LINE_TYPES),
  periodStart: z.string(),
  periodEnd: z.string(),
  dueOn: z.string(),
  amountCents: z.number().int(),
  state: z.enum(SCHEDULE_LINE_STATES),
  proration: prorationSchema.nullish(),
  entryId: z.string().nullish(),
});
export type ScheduleLine = z.infer<typeof scheduleLineSchema>;

/** The schedule of a lease from the current period on, at most 12 lines (`RentSchedule` of the core). */
export const rentScheduleSchema = z.object({
  leaseId: z.string(),
  items: z.array(scheduleLineSchema),
});
export type RentSchedule = z.infer<typeof rentScheduleSchema>;

/** What the tenant still has to pay, soonest first ("Mes prochains paiements", FR-LEDG-02 section 7). */
export function comingPayments(schedule: RentSchedule, count: number): ScheduleLine[] {
  return schedule.items.filter((line) => line.state === "PLANNED").slice(0, count);
}
