import { z } from "zod";

import { entryNoticeType, type Parse, TIME_ZONE } from "./showings.schema";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const REASON_MAX = 300;
export const WHO_MAX = 200;
export const ACTIONS_MAX = 500;
export const NATURE_MAX = 500;
export const NOTE_MAX = 500;
export const DAYS_MAX = 730;

export const NOTICE_TYPES = entryNoticeType.exclude(["REPAIR"]).options;
export type NoticeType = (typeof NOTICE_TYPES)[number];

const windowSchema = z.object({ start: z.string(), end: z.string() });
const stateSchema = z.enum(["AWAITING_AGREEMENT", "SENT", "CANCELLED"]);
const shortOf = z.enum(["NOTICE_DELAY", "HOURS"]);

/** `LandlordEntryNoticeList` of the core (FR-MNT-04): what the landlord sent to a unit and how it was answered. */
export const landlordNoticesSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      type: entryNoticeType,
      reason: z.string(),
      who: z.string(),
      landlordPresent: z.boolean(),
      windows: z.array(windowSchema),
      state: stateSchema,
      sentAt: z.string(),
      recipients: z.number(),
      acknowledged: z.number(),
      agreementFor: z.array(shortOf),
      tenants: z.number(),
      agreed: z.number(),
      proposals: z.array(
        z.object({
          from: z.string(),
          message: z.string(),
          proposedStart: z.string().nullish(),
          proposedAt: z.string(),
        }),
      ),
    }),
  ),
});
export type LandlordNotice = z.infer<typeof landlordNoticesSchema>["items"][number];

/** `UrgentEntryList`: PATTERN means more than two urgent entries in 30 days, which the TAL may read as abuse. */
export const urgentEntriesSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      occurredAt: z.string(),
      reason: z.string(),
      actions: z.string(),
      recipients: z.number(),
      warnings: z.array(z.enum(["PATTERN"])),
    }),
  ),
});
export type UrgentEntry = z.infer<typeof urgentEntriesSchema>["items"][number];

/** `MajorWorkNoticeList`: the notices of major work, with whether a registered letter is advised. */
export const majorWorkSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      nature: z.string(),
      startDate: z.string(),
      expectedDays: z.number(),
      evacuationDays: z.number(),
      compensation: z.string().nullish(),
      conditions: z.string().nullish(),
      sentAt: z.string(),
      recipients: z.number(),
      registeredMailRecommended: z.boolean(),
    }),
  ),
});
export type MajorWork = z.infer<typeof majorWorkSchema>["items"][number];

export type Entries = {
  notices: LandlordNotice[] | undefined;
  urgent: UrgentEntry[] | undefined;
  works: MajorWork[] | undefined;
};

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** How far the building's clock is from UTC at an instant, in milliseconds. */
function offsetAt(instant: number): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const part = (type: string) => Number(parts.find((one) => one.type === type)?.value);
  const local = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
  return local - Math.floor(instant / 1000) * 1000;
}

/** A day and a time on the wall of the building (Quebec only) as the instant the core stores. */
export function instantOf(day: string, time: string): string {
  const wall = Date.parse(`${day}T${time}:00Z`);
  const first = wall - offsetAt(wall);
  return new Date(wall - offsetAt(first)).toISOString();
}

export function checkedInstantOf(day: string, time: string): string | undefined {
  if (!z.iso.date().safeParse(day).success || !TIME.test(time)) return undefined;
  const iso = instantOf(day, time);
  const instant = Date.parse(iso);
  const wall = Date.parse(`${day}T${time}:00Z`);
  return instant + offsetAt(instant) === wall ? iso : undefined;
}

function validDay(day: string): boolean {
  return DAY.test(day) && !Number.isNaN(Date.parse(day));
}

export type NoticeBody = {
  type: NoticeType;
  reason: string;
  who: string;
  landlordPresent: boolean;
  windows: { start: string; end: string }[];
  askTenantAgreement: boolean;
};

/** Reads the entry-notice form: why, who goes in, whether the landlord is there and the day and hours. */
export function parseNotice(form: FormData): Parse<NoticeBody> {
  const type = NOTICE_TYPES.find((one) => one === text(form, "type"));
  if (type === undefined) return { ok: false, reason: "type" };
  const reason = text(form, "reason");
  if (reason.length === 0 || reason.length > REASON_MAX) return { ok: false, reason: "reason" };
  const who = text(form, "who");
  if (who.length === 0 || who.length > WHO_MAX) return { ok: false, reason: "who" };
  const date = text(form, "date");
  if (!validDay(date)) return { ok: false, reason: "date" };
  const start = text(form, "startTime");
  const end = text(form, "endTime");
  if (!TIME.test(start) || !TIME.test(end) || end <= start) return { ok: false, reason: "time" };
  return {
    ok: true,
    body: {
      type,
      reason,
      who,
      landlordPresent: form.get("landlordPresent") === "on",
      windows: [{ start: instantOf(date, start), end: instantOf(date, end) }],
      askTenantAgreement: form.get("askTenantAgreement") === "on",
    },
  };
}

export type UrgentBody = { occurredAt: string; reason: string; actions: string };

/** Reads the urgent-entry record: when someone went in, why it could not wait and what was done. */
export function parseUrgent(form: FormData): Parse<UrgentBody> {
  const date = text(form, "date");
  const time = text(form, "time");
  if (!validDay(date)) return { ok: false, reason: "date" };
  if (!TIME.test(time)) return { ok: false, reason: "time" };
  const reason = text(form, "reason");
  if (reason.length === 0 || reason.length > REASON_MAX) return { ok: false, reason: "reason" };
  const actions = text(form, "actions");
  if (actions.length === 0 || actions.length > ACTIONS_MAX) return { ok: false, reason: "actions" };
  return { ok: true, body: { occurredAt: instantOf(date, time), reason, actions } };
}

export type MajorWorkBody = {
  nature: string;
  startDate: string;
  expectedDays: number;
  evacuationDays: number;
  compensation: string | null;
  conditions: string | null;
};

function days(form: FormData, name: string, minimum: number): number | undefined {
  const value = Number(text(form, name));
  return Number.isInteger(value) && value >= minimum && value <= DAYS_MAX ? value : undefined;
}

/** Reads the major-work form: what, when it starts, how long, how many days away and what the tenant is offered. */
export function parseMajorWork(form: FormData): Parse<MajorWorkBody> {
  const nature = text(form, "nature");
  if (nature.length === 0 || nature.length > NATURE_MAX) return { ok: false, reason: "nature" };
  const startDate = text(form, "startDate");
  if (!validDay(startDate)) return { ok: false, reason: "date" };
  const expectedDays = days(form, "expectedDays", 1);
  if (expectedDays === undefined) return { ok: false, reason: "days" };
  const evacuationDays = days(form, "evacuationDays", 0);
  if (evacuationDays === undefined) return { ok: false, reason: "days" };
  const compensation = text(form, "compensation");
  const conditions = text(form, "conditions");
  if (compensation.length > NOTE_MAX || conditions.length > NOTE_MAX) return { ok: false, reason: "note" };
  return {
    ok: true,
    body: {
      nature,
      startDate,
      expectedDays,
      evacuationDays,
      compensation: compensation || null,
      conditions: conditions || null,
    },
  };
}

/** The message a tenant sends with "Proposer un autre moment". */
export function parseOtherTime(form: FormData): Parse<{ message: string }> {
  const message = text(form, "message");
  if (message.length === 0 || message.length > NOTE_MAX) return { ok: false, reason: "message" };
  return { ok: true, body: { message } };
}
