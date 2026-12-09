"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { EventOutcome } from "../schemas/lease-events.schema";
import { answerLeaseEvent, cancelLeaseEvent, recordLeaseEvent } from "./lease-events.service";

async function refreshed(outcome: EventOutcome): Promise<EventOutcome> {
  if (outcome.status === "done") revalidatePath(appPage("/leases/[leaseId]"), "page");
  return outcome;
}

export async function recordLeaseEventAction(leaseId: string, form: FormData): Promise<EventOutcome> {
  return refreshed(await recordLeaseEvent(leaseId, form, await getLocale()));
}

export async function answerLeaseEventAction(leaseId: string, eventId: string, form: FormData): Promise<EventOutcome> {
  return refreshed(await answerLeaseEvent(leaseId, eventId, form, await getLocale()));
}

export async function cancelLeaseEventAction(leaseId: string, eventId: string, reason: string): Promise<EventOutcome> {
  return refreshed(await cancelLeaseEvent(leaseId, eventId, reason, await getLocale()));
}
