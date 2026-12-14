import { z } from "zod";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9]{10}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const CODE = /^\d{6}$/;
const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Quebec only in this release: the slots are shown in the building's time. */
export const TIME_ZONE = "America/Toronto";

export const SLOT_MINUTES = [15, 20, 30] as const;
export const CAPACITIES = [1, 2, 3, 4, 5] as const;
export const VISITORS = [1, 2, 3, 4] as const;
export const INSTRUCTIONS_MAX = 300;
export const NAME_MAX = 120;
export const EMAIL_MAX = 200;
export const PHONE_MAX = 30;

const bookingSchema = z.object({
  id: z.string(),
  slotStart: z.string(),
  visitorName: z.string(),
  visitorEmail: z.string(),
  visitorPhone: z.string().nullish(),
  visitors: z.number(),
  state: z.enum(["PENDING", "BOOKED", "CANCELLED", "ATTENDED", "NO_SHOW"]),
});
export type ShowingBooking = z.infer<typeof bookingSchema>;

const windowSchema = z.object({
  id: z.string(),
  listingId: z.string(),
  date: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  slotMinutes: z.number(),
  capacity: z.number(),
  instructions: z.string().nullish(),
  state: z.enum(["DRAFT", "PUBLISHED", "CANCELLED"]),
  bookings: z.array(bookingSchema),
  warnings: z.array(z.enum(["OUTSIDE_SAFE_HOURS", "BEFORE_NON_RENEWAL"])).default([]),
});
export type ShowingWindow = z.infer<typeof windowSchema>;

/** `ShowingBoard` of the core (FR-APP-07): the windows of a listing with their bookings. */
export const boardSchema = z.object({
  occupied: z.boolean(),
  noticeSentAt: z.string().nullish(),
  windows: z.array(windowSchema),
});
export type ShowingBoard = z.infer<typeof boardSchema>;

/** `PublicShowings` of the core: the slots a visitor can still book. */
export const publicSlotsSchema = z.object({
  slots: z.array(z.object({ start: z.string(), end: z.string(), free: z.number() })),
});
export type PublicSlot = z.infer<typeof publicSlotsSchema>["slots"][number];

const entryWindowSchema = z.object({ start: z.string(), end: z.string() });
export const entryNoticeType = z.enum(["INSPECTION", "SHOWING_PROSPECTIVE_TENANT", "SHOWING_BUYER", "REPAIR"]);

/** `EntryNoticeList` of the core (FR-MNT-04): the notices of entry a tenant or occupant received. */
export const entryNoticeListSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      unitLabel: z.string(),
      type: entryNoticeType,
      reason: z.string(),
      who: z.string(),
      landlordPresent: z.boolean(),
      windows: z.array(entryWindowSchema),
      state: z.enum(["AWAITING_AGREEMENT", "SENT", "CANCELLED"]),
      sentAt: z.string(),
      acknowledged: z.boolean(),
      acknowledgedAt: z.string().nullish(),
      agreementFor: z.array(z.enum(["NOTICE_DELAY", "HOURS"])).default([]),
      canAgree: z.boolean().default(false),
      agreedAt: z.string().nullish(),
      repairRequestId: z.string().nullish(),
      tenantPermissionApplied: z.boolean().default(false),
    }),
  ),
});
export type EntryNotice = z.infer<typeof entryNoticeListSchema>["items"][number];

export type ShowingProblem =
  | "date"
  | "time"
  | "slot"
  | "capacity"
  | "instructions"
  | "name"
  | "email"
  | "phone"
  | "visitors"
  | "code"
  | "id"
  | "language"
  | "type"
  | "reason"
  | "who"
  | "actions"
  | "nature"
  | "days"
  | "note"
  | "message";

export type ShowingOutcome =
  | { status: "done" }
  | { status: "invalid"; reason: ShowingProblem }
  | { status: "refused"; message: string | undefined; code?: string | undefined };

export type Parse<T> = { ok: true; body: T } | { ok: false; reason: ShowingProblem };

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export function isId(value: string): boolean {
  return ID.test(value);
}

export function isSlug(value: string): boolean {
  return SLUG.test(value);
}

export function isToken(value: string): boolean {
  return TOKEN.test(value);
}

export function isCode(value: string): boolean {
  return CODE.test(value);
}

export type WindowBody = {
  date: string;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  capacity: number;
  instructions: string | null;
};

/** Reads the window form: a day, a start and end time, a slot of 15, 20 or 30 minutes, 1 to 5 people per slot. */
export function parseWindow(form: FormData): Parse<WindowBody> {
  const date = text(form, "date");
  if (!DAY.test(date) || Number.isNaN(Date.parse(date))) return { ok: false, reason: "date" };
  const startTime = text(form, "startTime");
  const endTime = text(form, "endTime");
  if (!TIME.test(startTime) || !TIME.test(endTime) || endTime <= startTime) return { ok: false, reason: "time" };
  const slotMinutes = Number(text(form, "slotMinutes"));
  if (!SLOT_MINUTES.some((one) => one === slotMinutes)) return { ok: false, reason: "slot" };
  const capacity = Number(text(form, "capacity"));
  if (!CAPACITIES.some((one) => one === capacity)) return { ok: false, reason: "capacity" };
  const instructions = text(form, "instructions");
  if (instructions.length > INSTRUCTIONS_MAX) return { ok: false, reason: "instructions" };
  return { ok: true, body: { date, startTime, endTime, slotMinutes, capacity, instructions: instructions || null } };
}

export type BookingBody = {
  slotStart: string;
  name: string;
  email: string;
  phone: string | null;
  visitors: number;
  language: "fr" | "en";
};

/** Reads the booking form of a visitor: who comes, how to reach them, how many, and the language of the emails. */
export function parseBooking(form: FormData, language: string): Parse<BookingBody> {
  const slotStart = text(form, "slotStart");
  if (Number.isNaN(Date.parse(slotStart))) return { ok: false, reason: "slot" };
  const name = text(form, "name");
  if (name.length === 0 || name.length > NAME_MAX) return { ok: false, reason: "name" };
  const email = text(form, "email");
  if (!EMAIL.test(email) || email.length > EMAIL_MAX) return { ok: false, reason: "email" };
  const phone = text(form, "phone");
  if (phone.length > PHONE_MAX) return { ok: false, reason: "phone" };
  const visitors = Number(text(form, "visitors"));
  if (!VISITORS.some((one) => one === visitors)) return { ok: false, reason: "visitors" };
  if (language !== "fr" && language !== "en") return { ok: false, reason: "language" };
  return { ok: true, body: { slotStart, name, email, phone: phone || null, visitors, language } };
}

/** The day of an instant in the building's time, as "2027-01-20". */
export function dayOf(instant: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date(instant));
}

/** The slots grouped by day, soonest first, so a visitor picks a day then a time. */
export function groupByDay<T extends { start: string }>(slots: T[]): { day: string; slots: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const slot of [...slots].sort((a, b) => a.start.localeCompare(b.start))) {
    const day = dayOf(slot.start);
    groups.set(day, [...(groups.get(day) ?? []), slot]);
  }
  return [...groups].map(([day, list]) => ({ day, slots: list }));
}

/** The translation key (under `showings.problems`) of what went wrong, or undefined when nothing did. */
export function showingProblem(outcome: ShowingOutcome): string | undefined {
  if (outcome.status === "done") return undefined;
  return outcome.status === "invalid" ? outcome.reason : "refused";
}

/** The sentence of the core when it refused (already localized), so the person reads why. */
export function refusalMessage(outcome: ShowingOutcome): string | undefined {
  return outcome.status === "refused" ? outcome.message : undefined;
}

/** Whether the visit has started, so the landlord can say whether the visitor came. */
export function started(slotStart: string, now: number): boolean {
  return Date.parse(slotStart) <= now;
}

/** How many windows wait to be published. */
export function drafts(board: ShowingBoard): number {
  return board.windows.filter((one) => one.state === "DRAFT").length;
}
