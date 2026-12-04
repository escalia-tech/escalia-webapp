import { z } from "zod";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const modeSchema = z.enum(["AMOUNT", "PERCENT"]);
export type SplitMode = z.infer<typeof modeSchema>;

const shareSchema = z.object({
  personId: z.string(),
  legalName: z.string(),
  value: z.number().nullish(),
  shareCents: z.number().nullish(),
});

const planSchema = z.object({
  mode: modeSchema,
  effectiveFrom: z.string(),
  shares: z.array(shareSchema),
});
export type SplitPlan = z.infer<typeof planSchema>;

/** `RentSplit` of the core (FR-LEDG-05): how the rent is shared and the proposal waiting for agreement. */
export const rentSplitSchema = z.object({
  leaseId: z.string(),
  solidarity: z.enum(["SOLIDARY", "JOINT", "NOT_APPLICABLE"]),
  periodCents: z.number(),
  current: planSchema,
  pending: z
    .object({
      id: z.string(),
      plan: planSchema,
      proposedBy: z.string(),
      acceptedBy: z.array(z.string()),
    })
    .nullish(),
});
export type RentSplit = z.infer<typeof rentSplitSchema>;

export type SplitProblem = "mode" | "day" | "shares" | "id";

export interface SplitProposal {
  mode: SplitMode;
  effectiveFrom: string;
  shares: { personId: string; value: number }[];
  tenantsAgreed?: boolean;
}

export type ProposalParse = { ok: true; body: SplitProposal } | { ok: false; reason: SplitProblem };

/** What a person types (dollars or percent, two decimals at most) as what the core stores (cents or basis points). */
export function toStored(typed: string): number | undefined {
  const text = typed.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return undefined;
  return Math.round(Number(text) * 100);
}

/** What the core stores as what a person types. */
export function toTyped(stored: number): string {
  return (stored / 100).toFixed(2);
}

/** Reads the proposal form: a mode, a later day and one value for each tenant (FR-LEDG-05 BR-1). */
export function parseProposal(form: FormData, landlord: boolean): ProposalParse {
  const mode = modeSchema.safeParse(form.get("mode"));
  if (!mode.success) return { ok: false, reason: "mode" };
  const day = form.get("effectiveFrom");
  if (typeof day !== "string" || !DAY.test(day)) return { ok: false, reason: "day" };
  const people = form.getAll("person");
  const typed = form.getAll("value");
  if (people.length === 0 || people.length !== typed.length) return { ok: false, reason: "shares" };
  const shares: SplitProposal["shares"] = [];
  for (const [index, person] of people.entries()) {
    const value = toStored(String(typed[index]));
    if (typeof person !== "string" || !ID.test(person) || value === undefined) return { ok: false, reason: "shares" };
    shares.push({ personId: person, value });
  }
  const agreed = landlord && form.get("tenantsAgreed") === "on";
  return {
    ok: true,
    body: { mode: mode.data, effectiveFrom: day, shares, ...(agreed ? { tenantsAgreed: true } : {}) },
  };
}

export type SplitOutcome =
  | { status: "done" }
  | { status: "invalid"; reason: SplitProblem }
  | { status: "refused"; message: string | undefined };

/** The translation key (under `leases.split.problems`) of what went wrong, or undefined when nothing did. */
export function splitProblem(outcome: SplitOutcome): string | undefined {
  if (outcome.status === "done") return undefined;
  return outcome.status === "invalid" ? outcome.reason : "refused";
}
