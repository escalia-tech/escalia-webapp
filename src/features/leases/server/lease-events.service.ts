import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type EventOutcome,
  type LeaseEventList,
  leaseEventListSchema,
  parseAnswer,
  parseRecording,
} from "../schemas/lease-events.schema";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The events are a side panel of the lease: when they cannot be read the rest of the page still shows (null). */
export async function fetchLeaseEvents(leaseId: string, language: string): Promise<LeaseEventList | null> {
  try {
    return await fetchBffPage(
      "lease.events",
      `/pages/leases/${encodeURIComponent(leaseId)}/events`,
      leaseEventListSchema,
      { language },
    );
  } catch {
    return null;
  }
}

async function send(
  operation: string,
  path: `/actions/${string}`,
  body: unknown,
  language: string,
): Promise<EventOutcome> {
  const result = await postBffAction(operation, path, body, language);
  return result.ok ? { status: "done" } : { status: "refused", message: result.message };
}

/** "Enregistrer un événement" (FR-LEASE-06 BR-1). */
export async function recordLeaseEvent(leaseId: string, form: FormData, language: string): Promise<EventOutcome> {
  if (!ID.test(leaseId)) return { status: "invalid", reason: "id" };
  const parsed = parseRecording(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return send("lease.event.record", `/actions/record-lease-event/${leaseId}`, parsed.body, language);
}

/** BR-3: consent, or a refusal with a serious reason. */
export async function answerLeaseEvent(
  leaseId: string,
  eventId: string,
  form: FormData,
  language: string,
): Promise<EventOutcome> {
  if (!ID.test(leaseId) || !ID.test(eventId)) return { status: "invalid", reason: "id" };
  const parsed = parseAnswer(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return send("lease.event.answer", `/actions/answer-lease-request/${leaseId}/${eventId}`, parsed.body, language);
}

/** BR-12: a mistaken event is cancelled with a reason, never deleted. */
export async function cancelLeaseEvent(
  leaseId: string,
  eventId: string,
  reason: string,
  language: string,
): Promise<EventOutcome> {
  if (!ID.test(leaseId) || !ID.test(eventId)) return { status: "invalid", reason: "id" };
  if (!reason.trim()) return { status: "invalid", reason: "reason" };
  return send(
    "lease.event.cancel",
    `/actions/cancel-lease-event/${leaseId}/${eventId}`,
    { reason: reason.trim() },
    language,
  );
}
