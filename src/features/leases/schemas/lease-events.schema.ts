import { z } from "zod";

import { dollarsToCents } from "./leases.schema";

/** The events the landlord records by hand; the renewal is automatic (FR-LEASE-06 BR-6). */
export const RECORDABLE_EVENT_TYPES = [
  "ASSIGNMENT_REQUEST",
  "SUBLET_REQUEST",
  "NON_RENEWAL_BY_TENANT",
  "NON_RENEWAL_BY_LANDLORD",
  "CO_TENANT_DEPARTURE",
  "MUTUAL_TERMINATION",
  "STATUTORY_RESILIATION",
  "DEATH_OF_TENANT",
  "TAL_DECISION",
  "END_OF_LEASE",
] as const;
export type RecordableEventType = (typeof RECORDABLE_EVENT_TYPES)[number];

export const EVENT_TYPES = [...RECORDABLE_EVENT_TYPES, "RENEWAL"] as const;
export const EVENT_STATES = ["OPEN", "ACCEPTED", "REFUSED", "DEEMED_ACCEPTED", "DONE", "CANCELLED"] as const;

/** One event of a lease (`LeaseEvent` of the core). */
export const leaseEventSchema = z.object({
  id: z.string(),
  leaseId: z.string(),
  type: z.enum(EVENT_TYPES),
  state: z.enum(EVENT_STATES),
  receivedOn: z.string(),
  effectiveOn: z.string().nullish(),
  responseDueOn: z.string().nullish(),
  daysLeft: z.number().int().nullish(),
  proposedPerson: z.string().nullish(),
  outcomeReason: z.string().nullish(),
  expensesCents: z.number().int().nullish(),
  notes: z.string().nullish(),
  /** FR-LEASE-06 BR-5: OUTSIDE_NOTICE_WINDOW on a tenant's non-renewal given late. */
  warning: z.string().nullish(),
  /** FR-LEASE-06 BR-4: who assigns and who takes the lease, when recorded. */
  assignment: z
    .object({
      assignorPersonId: z.string(),
      assigneeName: z.string(),
      assigneeEmail: z.string(),
      assigneeLanguage: z.enum(["fr", "en"]).nullish(),
    })
    .nullish(),
});
export type LeaseEvent = z.infer<typeof leaseEventSchema>;

export const leaseEventListSchema = z.object({ events: z.array(leaseEventSchema) });
export type LeaseEventList = z.infer<typeof leaseEventListSchema>;

/** Types that end the lease on a date: the landlord must give that date (FR-LEASE-06 BR-11). */
const ENDING: readonly RecordableEventType[] = [
  "NON_RENEWAL_BY_TENANT",
  "MUTUAL_TERMINATION",
  "STATUTORY_RESILIATION",
  "DEATH_OF_TENANT",
  "END_OF_LEASE",
];

/** An assignment or a sublet request waits for the landlord's answer within the legal delay (art. 1871). */
export function isRequest(type: RecordableEventType | "RENEWAL"): boolean {
  return type === "ASSIGNMENT_REQUEST" || type === "SUBLET_REQUEST";
}

export function endsLease(type: RecordableEventType): boolean {
  return ENDING.includes(type);
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export type EventProblem =
  | "type"
  | "received"
  | "effective"
  | "person"
  | "assignor"
  | "assigneeEmail"
  | "reason"
  | "expenses"
  | "id";
export type EventField =
  | "type"
  | "receivedOn"
  | "effectiveOn"
  | "proposedPerson"
  | "assignorPersonId"
  | "assigneeEmail"
  | "reason"
  | "expenses";

/** Which form control can fix a validation problem, when one exists. */
export function eventFieldProblem(problem: EventProblem | undefined, field: EventField): EventProblem | undefined {
  if (!problem) return undefined;
  const fieldByProblem: Record<EventProblem, EventField | undefined> = {
    type: "type",
    received: "receivedOn",
    effective: "effectiveOn",
    person: "proposedPerson",
    assignor: "assignorPersonId",
    assigneeEmail: "assigneeEmail",
    reason: "reason",
    expenses: "expenses",
    id: undefined,
  };
  return fieldByProblem[problem] === field ? problem : undefined;
}

export type RecordingParse =
  | {
      ok: true;
      body: {
        type: RecordableEventType;
        receivedOn: string;
        effectiveOn?: string;
        proposedPerson?: string;
        notes?: string;
        assignment?: {
          assignorPersonId: string;
          assigneeName: string;
          assigneeEmail: string;
          assigneeLanguage: "fr" | "en";
        };
      };
    }
  | { ok: false; reason: EventProblem };

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Reads the landlord's form. The core checks the rules; this checks only that the text is what it expects. */
export function parseRecording(form: FormData): RecordingParse {
  const type = RECORDABLE_EVENT_TYPES.find((one) => one === text(form, "type"));
  if (!type) return { ok: false, reason: "type" };
  const receivedOn = text(form, "receivedOn");
  if (!DAY.test(receivedOn)) return { ok: false, reason: "received" };
  const effectiveOn = text(form, "effectiveOn");
  if (effectiveOn && !DAY.test(effectiveOn)) return { ok: false, reason: "effective" };
  if (endsLease(type) && !effectiveOn) return { ok: false, reason: "effective" };
  const proposedPerson = text(form, "proposedPerson");
  if (isRequest(type) && !proposedPerson) return { ok: false, reason: "person" };
  const notes = text(form, "notes");
  const assignment = type === "ASSIGNMENT_REQUEST" ? parseAssignment(form, proposedPerson) : undefined;
  if (assignment && "problem" in assignment) return { ok: false, reason: assignment.problem };
  return {
    ok: true,
    body: {
      type,
      receivedOn,
      ...(effectiveOn ? { effectiveOn } : {}),
      ...(proposedPerson ? { proposedPerson } : {}),
      ...(notes ? { notes } : {}),
      ...(assignment ? { assignment } : {}),
    },
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * FR-LEASE-06 BR-4: the assignee's email makes the assignment take effect on its day (the assignee becomes a tenant
 * with the assignor's share). Without an email the request is only recorded, as before.
 */
function parseAssignment(
  form: FormData,
  assigneeName: string,
):
  | { assignorPersonId: string; assigneeName: string; assigneeEmail: string; assigneeLanguage: "fr" | "en" }
  | { problem: EventProblem }
  | undefined {
  const assigneeEmail = text(form, "assigneeEmail");
  if (!assigneeEmail) return undefined;
  if (assigneeEmail.length > 254 || !EMAIL.test(assigneeEmail)) return { problem: "assigneeEmail" };
  const assignorPersonId = text(form, "assignorPersonId");
  if (!ID.test(assignorPersonId)) return { problem: "assignor" };
  const assigneeLanguage = text(form, "assigneeLanguage") === "en" ? "en" : "fr";
  return { assignorPersonId, assigneeName, assigneeEmail, assigneeLanguage };
}

export type AnswerParse =
  | { ok: true; body: { consent: boolean; reason?: string; expensesCents?: number } }
  | { ok: false; reason: EventProblem };

/** BR-3: consent, or a refusal with a serious reason; the expenses (art. 1872) only go with a consent. */
export function parseAnswer(form: FormData): AnswerParse {
  const consent = text(form, "answer") === "consent";
  const reason = text(form, "reason");
  if (!consent && !reason) return { ok: false, reason: "reason" };
  const expenses = text(form, "expenses");
  const cents = expenses ? dollarsToCents(expenses) : undefined;
  if (consent && expenses && cents === undefined) return { ok: false, reason: "expenses" };
  return {
    ok: true,
    body: {
      consent,
      ...(reason ? { reason } : {}),
      ...(consent && cents !== undefined ? { expensesCents: cents } : {}),
    },
  };
}

export type EventOutcome =
  | { status: "done" }
  | { status: "invalid"; reason: EventProblem }
  | { status: "refused"; message: string | undefined };

/** The translation key (under `leases.events.problems`) of what went wrong, or undefined when nothing did. */
export function eventProblem(outcome: EventOutcome): string | undefined {
  if (outcome.status === "done") return undefined;
  if (outcome.status === "refused") return "refused";
  const fields = [
    "type",
    "receivedOn",
    "effectiveOn",
    "proposedPerson",
    "assignorPersonId",
    "assigneeEmail",
    "reason",
    "expenses",
  ] as const;
  const hasField = fields.some((field) => eventFieldProblem(outcome.reason, field) !== undefined);
  return hasField ? undefined : outcome.reason;
}
