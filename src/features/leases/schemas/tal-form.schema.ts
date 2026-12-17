import { z } from "zod";

import { dollarsToCentsOrZero } from "./leases.schema";

export const COST_KEYS = [
  "HEATING",
  "HOT_WATER",
  "GAS",
  "ELECTRICITY",
  "WATER_HEATER_RENTAL",
  "WATER_TAX",
  "SNOW_PARKING",
  "SNOW_BALCONY",
  "SNOW_ENTRANCE",
  "SNOW_STAIRS",
] as const;
export const FURNITURE_KEYS = ["TABLE", "CHAIR", "DRESSER", "SOFA", "ARMCHAIR", "BED"] as const;
export const APPLIANCE_KEYS = ["STOVE", "MICROWAVE", "DISHWASHER", "REFRIGERATOR", "WASHER", "DRYER"] as const;
export const HEATING_SOURCES = ["ELECTRICITY", "GAS", "OIL"] as const;
export const EXTRA_ROWS = 3;

const text = z.string().nullish();
const toggle = z.object({ enabled: z.boolean(), note: text });
const place = z.object({ count: z.number().int(), where: text });

/** A landlord block of section A (`FormContact` of the core). */
const contactSchema = z.object({
  name: text,
  address: z.object({ street: z.string(), unit: text, city: z.string(), postalCode: z.string() }).nullish(),
  phone: text,
  otherPhone: text,
  email: text,
  representedBy: text,
});

/** The details the official TAL form asks beyond the terms (`LeaseForm` of the core). */
export const leaseFormSchema = z.object({
  landlord: contactSchema.nullish(),
  coLandlord: contactSchema.nullish(),
  otherLandlords: z.array(contactSchema).nullish(),
  dwelling: z
    .object({
      rooms: z.number().nullish(),
      habitationOnly: z.boolean().nullish(),
      mixedUse: text,
      condo: z.boolean().nullish(),
      parkingOutdoor: place.nullish(),
      parkingIndoor: place.nullish(),
      storage: place.nullish(),
      otherAccessories: text,
      furnished: z.boolean().nullish(),
      appliances: z.array(z.string()).nullish(),
      furniture: z.record(z.string(), z.number()).nullish(),
      smokeAlarmUndertaking: z.boolean().nullish(),
    })
    .nullish(),
  rent: z
    .object({
      period: text,
      servicesCents: z.number().int().nullish(),
      subsidy: z.boolean().nullish(),
      subsidyNote: text,
      paymentPlace: text,
    })
    .nullish(),
  services: z
    .object({
      costs: z.record(z.string(), z.string()).nullish(),
      heatingSource: text,
      smokeFree: toggle.nullish(),
      landAccess: toggle.nullish(),
      pets: toggle.nullish(),
      caretaker: z.object({ name: text, phone: text, otherPhone: text, email: text }).nullish(),
      worksBefore: text,
      worksDuring: text,
    })
    .nullish(),
  clauseF: z.object({ kind: text, readyOn: text }).nullish(),
  clauseG: z
    .object({
      period: text,
      lastRentOn: text,
      lastRentCents: z.number().int().nullish(),
      formerSeniorResidence: z.boolean().nullish(),
      previousRentCents: z.number().int().nullish(),
      unchanged: z.boolean().nullish(),
      changes: text,
    })
    .nullish(),
  family: z.object({ spouseName: text }).nullish(),
  extraServices: z.array(z.object({ label: z.string(), costCents: z.number().int() })).nullish(),
});
export type LeaseForm = z.infer<typeof leaseFormSchema>;

export const leaseFormViewSchema = z.object({ form: leaseFormSchema, missing: z.array(z.string()) });
export type LeaseFormView = z.infer<typeof leaseFormViewSchema>;

/** Empty form fields mean no answer; an explicit zero must remain visible as `0`. */
export function centsFieldValue(cents: number | null | undefined): string {
  return cents == null ? "" : String(cents / 100);
}

export type TalFormReason = "money" | "number" | "date";
export type ParsedTalForm =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; reason: TalFormReason; field: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const COUNT = /^\d{1,3}$/;

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function given<K extends string>(key: K, value: string): Partial<Record<K, string>> {
  return value === "" ? {} : ({ [key]: value } as Record<K, string>);
}

function tri(form: FormData, name: string): boolean | undefined {
  const value = field(form, name);
  if (value === "yes") return true;
  return value === "no" ? false : undefined;
}

function answer(form: FormData, name: string): Partial<Record<string, boolean>> {
  const value = tri(form, name);
  return value === undefined ? {} : { [name]: value };
}

/** Whole number from a text input; undefined when empty, null when it is not a number. */
function count(form: FormData, name: string): number | undefined | null {
  const value = field(form, name);
  if (value === "") return undefined;
  return COUNT.test(value) ? Number(value) : null;
}

const ROOMS = /^(\d{1,2})(?:\s*(?:1\/2|½)|[.,]5)?$/;

/**
 * The number of rooms as Quebec writes it: "4 1/2", "4½", "4.5" or "4,5" is 4.5 (the bathroom is the half); a whole
 * number stays whole. Null when it is not a count of rooms from 1 to 30.
 */
export function parseRooms(text: string): number | null {
  const match = ROOMS.exec(text.trim());
  if (!match) return null;
  const rooms = Number(match[1]) + (match[0].length > (match[1] ?? "").length ? 0.5 : 0);
  return rooms >= 1 && rooms <= 30 ? rooms : null;
}

/** 4.5 as "4 1/2", 4 as "4". */
export function formatRooms(rooms: number): string {
  return Number.isInteger(rooms) ? String(rooms) : `${Math.floor(rooms)} 1/2`;
}

function roomsOf(form: FormData): number | undefined | null {
  const value = field(form, "rooms");
  return value === "" ? undefined : parseRooms(value);
}

function money(form: FormData, name: string): number | undefined | null {
  const value = field(form, name);
  if (value === "") return undefined;
  return dollarsToCentsOrZero(value) ?? null;
}

/** A landlord block of section A; its inputs start with `prefix` (`l` for the first landlord, `c` for the second). */
function contact(form: FormData, prefix: string) {
  const street = field(form, `${prefix}Street`);
  const address =
    street === ""
      ? {}
      : {
          address: {
            street,
            city: field(form, `${prefix}City`),
            postalCode: field(form, `${prefix}Postal`),
            ...given("unit", field(form, `${prefix}Unit`)),
          },
        };
  return {
    ...given("name", field(form, `${prefix}Name`)),
    ...address,
    ...given("phone", field(form, `${prefix}Phone`)),
    ...given("otherPhone", field(form, `${prefix}OtherPhone`)),
    ...given("email", field(form, `${prefix}Email`)),
    ...given("representedBy", field(form, `${prefix}Rep`)),
  };
}

function placeOf(form: FormData, prefix: string): { value?: { count: number; where?: string }; invalidField?: string } {
  const places = count(form, `${prefix}Count`);
  if (places === null) return { invalidField: `${prefix}Count` };
  if (places === undefined) return {};
  return { value: { count: places, ...given("where", field(form, `${prefix}Where`)) } };
}

function furniture(form: FormData): { values: Record<string, number>; invalidField?: string } {
  const out: Record<string, number> = {};
  for (const key of FURNITURE_KEYS) {
    const fieldName = `furniture_${key}`;
    const pieces = count(form, fieldName);
    if (pieces === null) return { values: out, invalidField: fieldName };
    if (typeof pieces === "number" && pieces > 0) out[key] = pieces;
  }
  return { values: out };
}

function dwelling(form: FormData): { body: Record<string, unknown>; invalidField?: string } {
  const rooms = roomsOf(form);
  const places = (["outdoor", "indoor", "storage"] as const).map((prefix) => placeOf(form, prefix));
  const [outdoor, indoor, storage] = places;
  const furnitureCounts = furniture(form);
  const body: Record<string, unknown> = {
    ...answer(form, "habitationOnly"),
    ...answer(form, "condo"),
    ...answer(form, "furnished"),
    ...given("mixedUse", field(form, "mixedUse")),
    ...given("otherAccessories", field(form, "otherAccessories")),
    appliances: APPLIANCE_KEYS.filter((key) => form.getAll("appliances").includes(key)),
    furniture: furnitureCounts.values,
    smokeAlarmUndertaking: form.get("smokeAlarm") === "on",
  };
  if (typeof rooms === "number") body.rooms = rooms;
  if (outdoor?.value) body.parkingOutdoor = outdoor.value;
  if (indoor?.value) body.parkingIndoor = indoor.value;
  if (storage?.value) body.storage = storage.value;
  const invalidField =
    rooms === null ? "rooms" : (furnitureCounts.invalidField ?? places.find((one) => one.invalidField)?.invalidField);
  return { body, invalidField };
}

function toggleOf(form: FormData, name: string) {
  const enabled = tri(form, name);
  return enabled === undefined ? {} : { [name]: { enabled, ...given("note", field(form, `${name}Note`)) } };
}

function services(form: FormData): Record<string, unknown> {
  const costs: Record<string, string> = {};
  for (const key of COST_KEYS) {
    const who = field(form, `cost_${key}`);
    if (who === "LANDLORD" || who === "TENANT") costs[key] = who;
  }
  const name = field(form, "careName");
  const caretaker = {
    ...given("name", name),
    ...given("phone", field(form, "carePhone")),
    ...given("otherPhone", field(form, "careOtherPhone")),
    ...given("email", field(form, "careEmail")),
  };
  const source = field(form, "heatingSource");
  return {
    costs,
    ...(HEATING_SOURCES.some((one) => one === source) ? { heatingSource: source } : {}),
    ...toggleOf(form, "smokeFree"),
    ...toggleOf(form, "landAccess"),
    ...toggleOf(form, "pets"),
    ...(Object.keys(caretaker).length > 0 ? { caretaker } : {}),
    ...given("worksBefore", field(form, "worksBefore")),
    ...given("worksDuring", field(form, "worksDuring")),
  };
}

function clauseG(form: FormData): { body: Record<string, unknown>; invalidField?: string } {
  const last = money(form, "gLast");
  const previous = money(form, "gPrevious");
  const body: Record<string, unknown> = {
    ...answer(form, "unchanged"),
    ...given("lastRentOn", field(form, "gLastOn")),
    ...given("changes", field(form, "gChanges")),
    formerSeniorResidence: form.get("gSenior") === "on",
  };
  const period = field(form, "gPeriod");
  if (period === "MONTH" || period === "WEEK" || period === "OTHER") body.period = period;
  if (typeof last === "number") body.lastRentCents = last;
  if (typeof previous === "number") body.previousRentCents = previous;
  const invalidField = last === null ? "gLast" : undefined;
  return { body, invalidField: invalidField ?? (previous === null ? "gPrevious" : undefined) };
}

function extras(form: FormData): { rows: { label: string; costCents: number }[]; invalidField?: string } {
  const rows: { label: string; costCents: number }[] = [];
  for (let row = 1; row <= EXTRA_ROWS; row++) {
    const label = field(form, `extraLabel_${row}`);
    const fieldName = `extraCost_${row}`;
    const cost = money(form, fieldName);
    if (cost === null) return { rows, invalidField: fieldName };
    if (label !== "") rows.push({ label, costCents: typeof cost === "number" ? cost : 0 });
  }
  return { rows };
}

/** Landlords beyond the two blocks of section A, from an annex or section H; up to 20 in all. */
export const OTHER_LANDLORDS = 18;

/** The other landlord blocks that hold anything, in order; a block emptied is removed. */
function otherLandlords(form: FormData) {
  const found: ReturnType<typeof contact>[] = [];
  for (let n = 1; n <= OTHER_LANDLORDS; n++) {
    const one = contact(form, `o${n}`);
    if (Object.keys(one).length > 0) found.push(one);
  }
  return found;
}

/** Reads the TAL form fields; the core checks what is missing, this only types the text. */
export function parseTalForm(form: FormData): ParsedTalForm {
  const home = dwelling(form);
  const g = clauseG(form);
  const more = extras(form);
  const services$ = money(form, "servicesCost");
  const readyOn = field(form, "fReady");
  if (readyOn !== "" && !DAY.test(readyOn)) return { ok: false, reason: "date", field: "fReady" };
  const lastOn = field(form, "gLastOn");
  if (lastOn !== "" && !DAY.test(lastOn)) return { ok: false, reason: "date", field: "gLastOn" };
  if (home.invalidField) return { ok: false, reason: "number", field: home.invalidField };
  const moneyField = g.invalidField ?? more.invalidField ?? (services$ === null ? "servicesCost" : undefined);
  if (moneyField) return { ok: false, reason: "money", field: moneyField };
  const period = field(form, "period") === "WEEK" ? "WEEK" : "MONTH";
  const kind = field(form, "fKind");
  const spouse = field(form, "spouse");
  const body: Record<string, unknown> = {
    landlord: contact(form, "l"),
    dwelling: home.body,
    rent: {
      period,
      ...(typeof services$ === "number" ? { servicesCents: services$ } : {}),
      ...answer(form, "subsidy"),
      ...given("subsidyNote", field(form, "subsidyNote")),
      ...given("paymentPlace", field(form, "paymentPlace")),
    },
    services: services(form),
    clauseG: g.body,
    family: given("spouseName", spouse),
    extraServices: more.rows,
  };
  const second = contact(form, "c");
  if (Object.keys(second).length > 0) body.coLandlord = second;
  body.otherLandlords = otherLandlords(form);
  if (kind === "NEW_BUILDING" || kind === "CHANGE_OF_USE") {
    body.clauseF = { kind, ...given("readyOn", readyOn) };
  }
  return { ok: true, body };
}
