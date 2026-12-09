import "server-only";

import type { BffActionResult } from "@/server/bff-pages/call";
import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type ModificationNotice,
  modificationNoticeListSchema,
  modificationNoticeSchema,
  type NoticeOutcome,
  parsePreparation,
  parseProof,
  type TenantNotice,
  tenantNoticeSchema,
} from "../schemas/renewal-notices.schema";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UPLOAD_TIMEOUT_MS = 30_000;

/** FR-REN-04: the lease's notices of modification, newest first. */
export async function fetchLeaseNotices(leaseId: string, language: string): Promise<ModificationNotice[]> {
  const list = await fetchBffPage("renewals.notices", "/pages/renewal-notices", modificationNoticeListSchema, {
    language,
    query: { leaseId },
  });
  return list.items;
}

function outcomeOf(result: BffActionResult, many = false): NoticeOutcome {
  if (!result.ok) return { status: "refused", message: result.message };
  const parsed = many
    ? modificationNoticeListSchema.safeParse(result.body)
    : modificationNoticeSchema.safeParse(result.body);
  if (!parsed.success) return { status: "refused", message: undefined };
  const notice = "items" in parsed.data ? parsed.data.items[0] : parsed.data;
  return { status: "done", notice };
}

/** Prepares the draft notice and its PDF; the core checks the window, the amounts and the disclaimer (BR-4). */
export async function prepareNotice(leaseId: string, form: FormData, language: string): Promise<NoticeOutcome> {
  if (!ID.test(leaseId)) return { status: "invalid", field: "leaseId" };
  const parsed = parsePreparation(leaseId, form);
  if (!parsed.ok) return { status: "invalid", field: parsed.field };
  return outcomeOf(
    await postBffAction("renewals.notice.prepare", "/actions/prepare-renewal-notices", parsed.body, language),
    true,
  );
}

/** Asks for the landlord's signature; the answer names the signing request to open. */
export async function signNotice(noticeId: string, language: string): Promise<NoticeOutcome> {
  if (!ID.test(noticeId)) return { status: "invalid", field: "noticeId" };
  const outcome = outcomeOf(
    await postBffAction("renewals.notice.sign", "/actions/sign-renewal-notices", { noticeIds: [noticeId] }, language),
    true,
  );
  if (outcome.status !== "done" || !outcome.notice?.signingRequestId) return outcome;
  return { ...outcome, signHere: `/sign/${outcome.notice.signingRequestId}` };
}

/** Sends the signed notice to the tenants' Escalia space and by email. */
export async function sendNotice(noticeId: string, language: string): Promise<NoticeOutcome> {
  if (!ID.test(noticeId)) return { status: "invalid", field: "noticeId" };
  return outcomeOf(
    await postBffAction("renewals.notice.send", `/actions/send-renewal-notice/${noticeId}`, {}, language),
  );
}

export async function withdrawNotice(noticeId: string, language: string): Promise<NoticeOutcome> {
  if (!ID.test(noticeId)) return { status: "invalid", field: "noticeId" };
  return outcomeOf(
    await postBffAction("renewals.notice.withdraw", `/actions/withdraw-renewal-notice/${noticeId}`, {}, language),
  );
}

/** A receipt proven outside Escalia (registered mail, bailiff, hand delivery): it starts the tenant's month. */
export async function recordDelivery(noticeId: string, form: FormData, language: string): Promise<NoticeOutcome> {
  if (!ID.test(noticeId)) return { status: "invalid", field: "noticeId" };
  const parsed = parseProof(form, "delivery");
  if (!parsed.ok) return { status: "invalid", field: parsed.field };
  const { recipientId, choice, reference, date, file } = parsed.fields;
  return outcomeOf(
    await postBffAction(
      "renewals.notice.delivery",
      `/actions/record-renewal-notice-delivery/${noticeId}`,
      {
        recipientId,
        method: choice,
        reference,
        receivedOn: date,
        fileName: file.name,
        contentBase64: Buffer.from(await file.arrayBuffer()).toString("base64"),
      },
      language,
      undefined,
      UPLOAD_TIMEOUT_MS,
    ),
  );
}

/** A tenant's answer that came on paper, with its scan. */
export async function recordPaperAnswer(noticeId: string, form: FormData, language: string): Promise<NoticeOutcome> {
  if (!ID.test(noticeId)) return { status: "invalid", field: "noticeId" };
  const parsed = parseProof(form, "answer");
  if (!parsed.ok) return { status: "invalid", field: parsed.field };
  const { recipientId, choice, date, file } = parsed.fields;
  return outcomeOf(
    await postBffAction(
      "renewals.notice.paper-answer",
      `/actions/record-renewal-notice-paper-answer/${noticeId}`,
      {
        recipientId,
        answer: choice,
        answeredOn: date,
        fileName: file.name,
        contentBase64: Buffer.from(await file.arrayBuffer()).toString("base64"),
      },
      language,
      undefined,
      UPLOAD_TIMEOUT_MS,
    ),
  );
}

/**
 * The tenant's view of the notice. With confirmReceipt, opening it in Escalia is the receipt that starts the month to
 * answer (C.c.Q. 1945); without it, the core only says a notice is waiting.
 */
export function fetchTenantNotice(
  leaseId: string,
  noticeId: string,
  confirmReceipt: boolean,
  language: string,
): Promise<TenantNotice> {
  return fetchBffPage("renewals.tenant-notice", `/pages/my-renewal-notice/${leaseId}/${noticeId}`, tenantNoticeSchema, {
    language,
    query: { confirmReceipt: String(confirmReceipt) },
  });
}

/** "Open the notice": confirms the receipt; false when the core refused or the ids are not valid. */
export async function confirmTenantReceipt(leaseId: string, noticeId: string, language: string): Promise<boolean> {
  if (!ID.test(leaseId) || !ID.test(noticeId)) return false;
  return fetchTenantNotice(leaseId, noticeId, true, language).then(
    (notice) => notice.receiptConfirmed,
    () => false,
  );
}

export type TenantAnswerOutcome =
  | { status: "done"; signHere: string | undefined }
  | { status: "refused"; message: string | undefined };

/** The tenant's answer: the core prepares the signed reply; the tenant then signs it. */
export async function answerNotice(
  leaseId: string,
  noticeId: string,
  answer: string,
  language: string,
): Promise<TenantAnswerOutcome> {
  if (!ID.test(leaseId) || !ID.test(noticeId) || !["ACCEPT", "REFUSE", "LEAVE"].includes(answer)) {
    return { status: "refused", message: undefined };
  }
  const result = await postBffAction(
    "renewals.notice.answer",
    `/actions/answer-renewal-notice/${leaseId}/${noticeId}`,
    { answer },
    language,
  );
  if (!result.ok) return { status: "refused", message: result.message };
  const parsed = tenantNoticeSchema.safeParse(result.body);
  if (!parsed.success) return { status: "refused", message: undefined };
  const request = parsed.data.answerSigningRequestId;
  return { status: "done", signHere: request ? `/sign/${request}` : undefined };
}
