import { z } from "zod";

export const CATEGORIES = [
  "INSURANCE",
  "SNOW_REMOVAL",
  "LAWN_LANDSCAPING",
  "EXTERMINATION",
  "ELEVATOR",
  "FIRE_SAFETY",
  "CLEANING",
  "WASTE",
  "HVAC",
  "OTHER",
] as const;
export const RENEWALS = ["AUTOMATIC", "MANUAL", "NONE"] as const;
export const BILLINGS = ["ONCE", "MONTHLY", "QUARTERLY", "SEASONAL", "YEARLY"] as const;
export const STATES = ["UPCOMING", "ACTIVE", "TO_RENEW", "EXPIRED", "ENDED"] as const;

/** `ServiceContract` of the core (FR-PORT-06); the BFF relays it as it is. */
export const serviceContractSchema = z.object({
  id: z.string(),
  contractorName: z.string().nullish(),
  category: z.enum(CATEGORIES),
  label: z.string().nullish(),
  startsOn: z.string(),
  endsOn: z.string().nullish(),
  renewalKind: z.enum(RENEWALS),
  amountCents: z.number(),
  billingPeriod: z.enum(BILLINGS),
  state: z.enum(STATES),
  currentTermEndsOn: z.string().nullish(),
  noticeDeadline: z.string().nullish(),
  monthlyCents: z.number(),
});
export type ServiceContract = z.infer<typeof serviceContractSchema>;

/** `BuildingContractsPage` of escalia-bff `pages.yaml`: the contracts of a building and what they cost a month. */
export const buildingContractsSchema = z.object({
  items: z.array(serviceContractSchema),
  costs: z.object({ monthlyCents: z.number(), contracts: z.number() }),
});
export type BuildingContracts = z.infer<typeof buildingContractsSchema>;

export const contractorSchema = z.object({ id: z.string(), name: z.string(), archived: z.boolean().nullish() });
export const contractorsSchema = z.object({ items: z.array(contractorSchema) });
export type Contractor = z.infer<typeof contractorSchema>;

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Dollars typed by a person ("1 250,50") as whole cents, or undefined when it is not a positive amount. */
export function parseDollars(raw: string): number | undefined {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(raw.replace(/[\s ]/g, ""));
  if (!match) return undefined;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 ? cents : undefined;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type ContractReason = "category" | "startsOn" | "endsOn" | "amount" | "renewal" | "billing";
export type InvalidReason = ContractReason | "id" | "endedOn" | "name";
export type ContractParse = { ok: true; body: Record<string, unknown> } | { ok: false; reason: ContractReason };

function oneOf<T extends string>(values: readonly T[], raw: string): T | undefined {
  return values.find((value) => value === raw);
}

/** The new-contract form as the body of the core: the whole contract belongs to the one building (share 100 %). */
export function parseContractForm(form: FormData, buildingId: string): ContractParse {
  const category = oneOf(CATEGORIES, text(form, "category"));
  if (!category) return { ok: false, reason: "category" };
  const startsOn = text(form, "startsOn");
  if (!DATE.test(startsOn)) return { ok: false, reason: "startsOn" };
  const endsOn = text(form, "endsOn");
  if (endsOn !== "" && !DATE.test(endsOn)) return { ok: false, reason: "endsOn" };
  const amountCents = parseDollars(text(form, "amount"));
  if (amountCents === undefined) return { ok: false, reason: "amount" };
  const renewalKind = oneOf(RENEWALS, text(form, "renewalKind"));
  if (!renewalKind) return { ok: false, reason: "renewal" };
  const billingPeriod = oneOf(BILLINGS, text(form, "billingPeriod"));
  if (!billingPeriod) return { ok: false, reason: "billing" };
  const contractorId = text(form, "contractorId");
  const label = text(form, "label");
  const renewalMonths = Number(text(form, "renewalMonths"));
  const noticeDays = Number(text(form, "noticeDays"));
  return {
    ok: true,
    body: {
      category,
      startsOn,
      renewalKind,
      amountCents,
      billingPeriod,
      taxesIncluded: form.get("taxesIncluded") === "on",
      buildings: [{ buildingId, shareBp: 10000 }],
      ...(contractorId === "" ? {} : { contractorId }),
      ...(label === "" ? {} : { label }),
      ...(endsOn === "" ? {} : { endsOn }),
      ...(renewalKind === "AUTOMATIC" && renewalMonths > 0 ? { renewalMonths } : {}),
      ...(renewalKind === "AUTOMATIC" && noticeDays > 0 ? { noticeDays } : {}),
    },
  };
}

export type EndParse = { ok: true; body: { endedOn: string; note?: string } } | { ok: false };

/** The end-of-contract form: a date, and an optional note. */
export function parseEndForm(form: FormData): EndParse {
  const endedOn = text(form, "endedOn");
  if (!DATE.test(endedOn)) return { ok: false };
  const note = text(form, "note");
  return { ok: true, body: { endedOn, ...(note === "" ? {} : { note: note.slice(0, 500) }) } };
}

export type ContractorParse = { ok: true; body: { name: string; phone?: string; email?: string } } | { ok: false };

/** The quick contractor form: the name is required, the rest is optional. */
export function parseContractorForm(form: FormData): ContractorParse {
  const name = text(form, "name");
  if (name === "" || name.length > 120) return { ok: false };
  const phone = text(form, "phone");
  const email = text(form, "email");
  return { ok: true, body: { name, ...(phone === "" ? {} : { phone }), ...(email === "" ? {} : { email }) } };
}
