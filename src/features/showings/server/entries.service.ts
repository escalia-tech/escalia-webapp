import "server-only";

import type { ZodType } from "zod";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type Entries,
  landlordNoticesSchema,
  majorWorkSchema,
  parseMajorWork,
  parseNotice,
  parseOtherTime,
  parseUrgent,
  urgentEntriesSchema,
} from "../schemas/entries.schema";
import { isId, type ShowingOutcome } from "../schemas/showings.schema";

type Result = Awaited<ReturnType<typeof postBffAction>>;

function outcomeOf(result: Result): ShowingOutcome {
  return result.ok ? { status: "done" } : { status: "refused", message: result.message, code: result.code };
}

async function read<T extends { items: unknown[] }>(
  key: string,
  path: `/pages/${string}`,
  schema: ZodType<T>,
  language: string,
): Promise<T["items"] | undefined> {
  try {
    return (await fetchBffPage(key, path, schema, { language })).items;
  } catch {
    return undefined;
  }
}

/** What the landlord did to enter the unit; a list that cannot be read is undefined and the rest still shows. */
export async function fetchEntries(unitId: string, language: string): Promise<Entries> {
  if (!isId(unitId)) return { notices: undefined, urgent: undefined, works: undefined };
  const base = `/pages/units/${unitId}` as const;
  const [notices, urgent, works] = await Promise.all([
    read("entries.notices", `${base}/entry-notices`, landlordNoticesSchema, language),
    read("entries.urgent", `${base}/urgent-entries`, urgentEntriesSchema, language),
    read("entries.works", `${base}/major-work-notices`, majorWorkSchema, language),
  ]);
  return { notices, urgent, works };
}

export async function sendNotice(unitId: string, form: FormData, language: string): Promise<ShowingOutcome> {
  if (!isId(unitId)) return { status: "invalid", reason: "id" };
  const notice = parseNotice(form);
  if (!notice.ok) return { status: "invalid", reason: notice.reason };
  return outcomeOf(await postBffAction("entries.send", `/actions/send-entry-notice/${unitId}`, notice.body, language));
}

export async function cancelNotice(noticeId: string, language: string): Promise<ShowingOutcome> {
  if (!isId(noticeId)) return { status: "invalid", reason: "id" };
  return outcomeOf(await postBffAction("entries.cancel", `/actions/cancel-entry-notice/${noticeId}`, {}, language));
}

export async function recordUrgent(unitId: string, form: FormData, language: string): Promise<ShowingOutcome> {
  if (!isId(unitId)) return { status: "invalid", reason: "id" };
  const urgent = parseUrgent(form);
  if (!urgent.ok) return { status: "invalid", reason: urgent.reason };
  return outcomeOf(
    await postBffAction("entries.urgent", `/actions/record-urgent-entry/${unitId}`, urgent.body, language),
  );
}

export async function sendMajorWork(unitId: string, form: FormData, language: string): Promise<ShowingOutcome> {
  if (!isId(unitId)) return { status: "invalid", reason: "id" };
  const work = parseMajorWork(form);
  if (!work.ok) return { status: "invalid", reason: work.reason };
  return outcomeOf(
    await postBffAction("entries.works", `/actions/send-major-work-notice/${unitId}`, work.body, language),
  );
}

/** The tenant agrees to a notice that is short of the delay or the hours. */
export async function agreeNotice(noticeId: string, language: string): Promise<ShowingOutcome> {
  if (!isId(noticeId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction("tenant.entryNotice.agree", `/actions/agree-entry-notice/${noticeId}`, {}, language),
  );
}

/** "Proposer un autre moment": a message to the landlord, who may send a new notice. */
export async function proposeOtherTime(noticeId: string, form: FormData, language: string): Promise<ShowingOutcome> {
  if (!isId(noticeId)) return { status: "invalid", reason: "id" };
  const proposal = parseOtherTime(form);
  if (!proposal.ok) return { status: "invalid", reason: proposal.reason };
  return outcomeOf(
    await postBffAction("tenant.entryNotice.other", `/actions/propose-other-time/${noticeId}`, proposal.body, language),
  );
}
