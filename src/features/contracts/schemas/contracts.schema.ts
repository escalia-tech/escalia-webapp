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
  contractorId: z.string().nullish(),
  contractorName: z.string().nullish(),
  category: z.enum(CATEGORIES),
  label: z.string().nullish(),
  requiredByText: z.string().nullish(),
  startsOn: z.string(),
  endsOn: z.string().nullish(),
  renewalKind: z.enum(RENEWALS),
  renewalMonths: z.number().nullish(),
  noticeDays: z.number().nullish(),
  amountCents: z.number(),
  billingPeriod: z.enum(BILLINGS),
  taxesIncluded: z.boolean().nullish(),
  state: z.enum(STATES),
  currentTermEndsOn: z.string().nullish(),
  noticeDeadline: z.string().nullish(),
  monthlyCents: z.number(),
  buildings: z.array(z.object({ buildingId: z.string(), shareBp: z.number(), monthlyCents: z.number() })),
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

export type ContractReason =
  | "category"
  | "contractor"
  | "label"
  | "requiredByText"
  | "startsOn"
  | "endsOn"
  | "amount"
  | "renewal"
  | "billing"
  | "shares";
export type InvalidReason = ContractReason | "id" | "endedOn" | "name";
export type ContractInlineField =
  | "category"
  | "contractor"
  | "label"
  | "requiredByText"
  | "startsOn"
  | "endsOn"
  | "amount"
  | "renewalKind"
  | "billingPeriod"
  | "endedOn"
  | "name";

/** Returns the field that can fix a validation result, leaving cross-field and identifier errors at form level. */
export function contractFieldProblem(
  reason: InvalidReason | undefined,
  field: ContractInlineField,
): InvalidReason | undefined {
  if (!reason || reason === "id" || reason === "shares") return undefined;
  const fieldByReason: Partial<Record<InvalidReason, ContractInlineField>> = {
    category: "category",
    contractor: "contractor",
    label: "label",
    requiredByText: "requiredByText",
    startsOn: "startsOn",
    endsOn: "endsOn",
    amount: "amount",
    renewal: "renewalKind",
    billing: "billingPeriod",
    endedOn: "endedOn",
    name: "name",
  };
  return fieldByReason[reason] === field ? reason : undefined;
}
const FULL_SHARE_BP = 10_000;

/**
 * The buildings a contract covers and their shares (BR-11). On a new contract the current building is always in; the
 * others come from the checked boxes (on an edit, only the checked boxes). With no percentage typed the shares are
 * equal, the first building taking the remainder; with percentages typed they must be at least 0.01 % each and total
 * exactly 100 %.
 */
export function parseShares(
  form: FormData,
  buildingId?: string,
): { buildingId: string; shareBp: number }[] | undefined {
  const checked = form.getAll("buildingId").filter((id): id is string => typeof id === "string");
  const unique = [...new Set(buildingId === undefined ? checked : [buildingId, ...checked])];
  if (unique.length === 0) return undefined;
  const typed = unique.map((id) => text(form, `percent:${id}`));
  if (typed.every((value) => value === "")) {
    const each = Math.floor(FULL_SHARE_BP / unique.length);
    return unique.map((id, index) => ({
      buildingId: id,
      shareBp: index === 0 ? FULL_SHARE_BP - each * (unique.length - 1) : each,
    }));
  }
  const shares = unique.map((id, index) => ({ buildingId: id, shareBp: percentToBp(typed[index] ?? "") }));
  const total = shares.reduce((sum, share) => sum + share.shareBp, 0);
  return shares.every((share) => share.shareBp >= 1) && total === FULL_SHARE_BP ? shares : undefined;
}

function percentToBp(raw: string): number {
  const match = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(raw.replace(/\s/g, ""));
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : 0;
}

export type ContractParse = { ok: true; body: Record<string, unknown> } | { ok: false; reason: ContractReason };

function oneOf<T extends string>(values: readonly T[], raw: string): T | undefined {
  return values.find((value) => value === raw);
}

/** The contract form as the body of the core, with the shares of the buildings it covers; a new one from a building. */
export function parseContractForm(form: FormData, buildingId?: string): ContractParse {
  const category = oneOf(CATEGORIES, text(form, "category"));
  if (!category) return { ok: false, reason: "category" };
  const contractorId = text(form, "contractorId");
  if (category !== "INSURANCE" && contractorId === "") return { ok: false, reason: "contractor" };
  const label = text(form, "label");
  if (category === "OTHER" && label === "") return { ok: false, reason: "label" };
  const requiredByText = text(form, "requiredByText");
  if (requiredByText.length > 160) return { ok: false, reason: "requiredByText" };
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
  const buildings = parseShares(form, buildingId);
  if (!buildings) return { ok: false, reason: "shares" };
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
      buildings,
      ...(contractorId === "" ? {} : { contractorId }),
      ...(label === "" ? {} : { label }),
      ...(requiredByText === "" ? {} : { requiredByText }),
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
