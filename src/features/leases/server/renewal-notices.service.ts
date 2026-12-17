import "server-only";

import { z } from "zod";

import { parseSignatureForm } from "@/features/signing/schemas/signing.schema";
import type { BffActionResult } from "@/server/bff-pages/call";
import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type BatchOutcome,
  type CalculationChoice,
  calculationChoices,
  inBatches,
  type ModificationNotice,
  modificationNoticeListSchema,
  modificationNoticeSchema,
  type NoticeOutcome,
  parseBatchPreparation,
  parsePreparation,
  parseProof,
  type TenantNotice,
  tenantNoticeSchema,
  tenantNoticesToAnswerSchema,
} from "../schemas/renewal-notices.schema";
import { savedRentCalculationSchema } from "../schemas/rent-calculator.schema";
import { fetchLeasesByBuilding } from "./leases.service";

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

/** FR-TEN-01 AC-5: the notices of modification this tenant still has to answer; reading them confirms no receipt. */
export async function fetchTenantNoticesToAnswer(leaseId: string, language: string): Promise<TenantNotice[]> {
  const list = await fetchBffPage(
    "renewals.tenant-notices",
    `/pages/my-renewal-notices/${leaseId}`,
    tenantNoticesToAnswerSchema,
    { language },
  );
  return list.items;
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

const NOT_SIGNED_YET = "renewals.notice.not_signed";
const SEND_ATTEMPTS = 3;
const SEND_PAUSE_MS = 1_000;

function batchOf(result: BffActionResult): BatchOutcome {
  if (!result.ok) return { status: "refused", message: result.message };
  const parsed = modificationNoticeListSchema.safeParse(result.body);
  return parsed.success ? { status: "done", notices: parsed.data.items } : { status: "refused", message: undefined };
}

/** BR-4: one draft per lease ticked in a saved calculation of one building, all or none. */
export async function prepareNotices(calculationId: string, form: FormData, language: string): Promise<BatchOutcome> {
  const parsed = parseBatchPreparation(calculationId, form);
  if (!parsed.ok) return { status: "invalid", field: parsed.field };
  return batchOf(
    await postBffAction("renewals.notice.prepare-batch", "/actions/prepare-renewal-notices", parsed.body, language),
  );
}

/**
 * BR-4 with FR-DOC-02 BR-12: one signing request per notice, then one signature over all of them: the landlord
 * types their name (and may draw) once and confirms once. Each notice keeps its own signature evidence and hash.
 */
export async function signNoticesAtOnce(noticeIds: string[], form: FormData, language: string): Promise<BatchOutcome> {
  if (noticeIds.length === 0 || noticeIds.some((one) => !ID.test(one))) return { status: "invalid", field: "noticeId" };
  const signature = parseSignatureForm(form);
  if (!signature.ok) return { status: "invalid", field: signature.reason };
  if (form.get("consent") !== "on") return { status: "invalid", field: "consent" };
  const asked = batchOf(
    await postBffAction("renewals.notice.sign", "/actions/sign-renewal-notices", { noticeIds }, language),
  );
  if (asked.status !== "done") return asked;
  const requestIds = asked.notices.flatMap((one) => (one.signingRequestId ? [one.signingRequestId] : []));
  for (const requestIdBatch of inBatches(requestIds)) {
    const signed = await postBffAction(
      "signing.sign-batch",
      "/actions/signing/sign-batch",
      { requestIds: requestIdBatch, ...signature.body },
      language,
    );
    if (!signed.ok) {
      return { status: "refused", message: signed.message, nameVariation: signed.code === "signing.name_variation" };
    }
  }
  return asked;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sends every signed notice. A signature is recorded on the notice just after it is given, so a notice that is not
 * signed yet is tried again a moment later before the batch reports it.
 */
export async function sendNotices(noticeIds: string[], language: string): Promise<BatchOutcome> {
  if (noticeIds.length === 0 || noticeIds.some((one) => !ID.test(one))) return { status: "invalid", field: "noticeId" };
  const sent: ModificationNotice[] = [];
  for (const noticeId of noticeIds) {
    let attempt = 0;
    for (;;) {
      attempt += 1;
      const result = await postBffAction(
        "renewals.notice.send",
        `/actions/send-renewal-notice/${noticeId}`,
        {},
        language,
      );
      if (!result.ok && result.code === NOT_SIGNED_YET && attempt < SEND_ATTEMPTS) {
        await pause(SEND_PAUSE_MS);
        continue;
      }
      if (!result.ok) return { status: "refused", message: result.message };
      const parsed = modificationNoticeSchema.safeParse(result.body);
      if (!parsed.success) return { status: "refused", message: undefined };
      sent.push(parsed.data);
      break;
    }
  }
  return { status: "done", notices: sent };
}

/** The saved calculations of the lease's building that propose a rent for its unit, for the lease's notice form. */
export async function fetchLeaseCalculations(
  leaseId: string,
  unitId: string,
  language: string,
): Promise<CalculationChoice[]> {
  const groups = await fetchLeasesByBuilding(language);
  const building = groups.find((group) => group.leases.some((lease) => lease.id === leaseId));
  if (!building) return [];
  const list = await fetchBffPage(
    "renewals.calculations",
    "/pages/rent-calculations",
    z.object({ items: z.array(savedRentCalculationSchema) }),
    { language, query: { buildingId: building.buildingId, unitId } },
  );
  return calculationChoices(list.items, unitId);
}
