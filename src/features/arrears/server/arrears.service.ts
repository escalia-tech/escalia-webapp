import "server-only";

import { z } from "zod";

import { downloadLink } from "@/features/portfolio/server/documents.service";
import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type ArrearsCase,
  type ArrearsOutcome,
  type ArrearsPreparation,
  type ArrearsSettings,
  arrearsCaseListSchema,
  arrearsCaseSchema,
  arrearsEscalationSchema,
  arrearsPreparationSchema,
  arrearsSettingsSchema,
  draftInstalmentsSchema,
  type EvidencePack,
  type EvidencePackInput,
  evidencePackInputSchema,
  evidencePackSchema,
  ID,
  type LeaseReminderSettings,
  leaseReminderSettingsSchema,
  MAX_DELIVERY_PROOF_BYTES,
  type NoticeText,
  noticeTextSchema,
  outcomeOf,
  parseLeaseReminderSettings,
  parsePause,
  parseSettings,
  proofFieldsSchema,
  reviewedRentSchema,
  type SavedDraft,
} from "../schemas/arrears.schema";

/** The cases not resolved, the most days late first, or one lease's cases; null when the core cannot answer. */
export async function fetchArrearsCases(language: string, leaseId?: string): Promise<ArrearsCase[] | null> {
  if (leaseId !== undefined && !ID.test(leaseId)) return null;
  try {
    return (
      await fetchBffPage("arrears.cases", "/pages/arrears", arrearsCaseListSchema, {
        language,
        query: { leaseId },
      })
    ).items;
  } catch {
    return null;
  }
}

export async function fetchArrearsSettings(language: string): Promise<ArrearsSettings | null> {
  try {
    return await fetchBffPage("arrears.settings", "/pages/arrears-settings", arrearsSettingsSchema, { language });
  } catch {
    return null;
  }
}

/** "Mettre en pause" (BR-3). */
export async function pauseCase(caseId: string, form: FormData, language: string): Promise<ArrearsOutcome> {
  if (!ID.test(caseId)) return { status: "invalid", reason: "id" };
  const parsed = parsePause(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcomeOf(
    await postBffAction("arrears.pause", `/actions/pause-arrears-case/${caseId}`, parsed.body, language),
  );
}

/** "Reprendre" (BR-3). */
export async function resumeCase(caseId: string, language: string): Promise<ArrearsOutcome> {
  if (!ID.test(caseId)) return { status: "invalid", reason: "id" };
  return outcomeOf(await postBffAction("arrears.resume", `/actions/resume-arrears-case/${caseId}`, {}, language));
}

/** BR-1: the threshold under which no case opens; owners only (the core refuses co-owners). */
export async function updateThreshold(form: FormData, language: string): Promise<ArrearsOutcome> {
  const parsed = parseSettings(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcomeOf(await postBffAction("arrears.settings", "/actions/update-arrears-settings", parsed.body, language));
}

export async function fetchLeaseReminderSettings(leaseId: string, language: string): Promise<LeaseReminderSettings> {
  return fetchBffPage(
    "arrears.lease-settings",
    `/pages/lease-reminder-settings/${leaseId}`,
    leaseReminderSettingsSchema,
    { language },
  );
}

export async function updateLeaseReminderSettings(
  leaseId: string,
  form: FormData,
  language: string,
): Promise<ArrearsOutcome> {
  if (!ID.test(leaseId)) return { status: "invalid", reason: "id" };
  const parsed = parseLeaseReminderSettings(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return outcomeOf(
    await postBffAction("arrears.lease-settings", `/actions/set-lease-reminder-tone/${leaseId}`, parsed.body, language),
  );
}

export async function fetchArrearsToday(language: string): Promise<ArrearsCase[]> {
  return (await fetchBffPage("arrears.today", "/pages/today", arrearsCaseListSchema, { language })).items;
}

export function fetchArrearsCase(caseId: string, language: string): Promise<ArrearsCase> {
  if (!ID.test(caseId)) throw new Error("Invalid arrears case id");
  return fetchBffPage("arrears.case", `/pages/arrears/${caseId}` as `/pages/${string}`, arrearsCaseSchema, {
    language,
  });
}

export function fetchArrearsPreparation(caseId: string, language: string): Promise<ArrearsPreparation> {
  return fetchBffPage("arrears.preparation", `/pages/arrears-preparation/${caseId}`, arrearsPreparationSchema, {
    language,
  });
}

export async function savePaymentPlanDraft(
  caseId: string,
  instalments: { dueOn: string; amountCents: number }[],
  language: string,
): Promise<ArrearsOutcome> {
  if (!ID.test(caseId)) return { status: "invalid", reason: "id" };
  const parsed = draftInstalmentsSchema.safeParse(instalments);
  if (!parsed.success) return { status: "invalid", reason: "instalments" };
  return outcomeOf(
    await postBffAction(
      "arrears.plan-draft",
      `/actions/save-payment-plan-draft/${caseId}`,
      { instalments: parsed.data },
      language,
    ),
  );
}

export async function saveFormalDemandDraft(
  caseId: string,
  acknowledgeNoReminder: boolean,
  reviewedRent: { dueOn: string; amountCents: number }[],
  text: NoticeText,
  language: string,
): Promise<ArrearsOutcome> {
  if (!ID.test(caseId)) return { status: "invalid", reason: "id" };
  const parsed = reviewedRentSchema.safeParse(reviewedRent);
  const notes = noticeTextSchema.safeParse(text);
  if (!parsed.success || !notes.success) return { status: "refused", message: undefined };
  return outcomeOf(
    await postBffAction(
      "arrears.demand-draft",
      `/actions/save-formal-demand-draft/${caseId}`,
      { acknowledgeNoReminder, reviewedRent: parsed.data, ...notes.data },
      language,
    ),
  );
}

export function fetchArrearsEscalation(caseId: string, language: string) {
  return fetchBffPage("arrears.escalation", `/pages/arrears-escalation/${caseId}`, arrearsEscalationSchema, {
    language,
  });
}

export type EvidencePackOutcome = { status: "done"; pack: EvidencePack } | { status: "refused"; message?: string };

export async function requestEvidencePack(
  caseId: string,
  input: EvidencePackInput,
  language: string,
): Promise<EvidencePackOutcome> {
  if (!ID.test(caseId)) return { status: "refused" };
  const parsed = evidencePackInputSchema.safeParse(input);
  if (!parsed.success) return { status: "refused" };
  const result = await postBffAction(
    "arrears.evidence-pack",
    `/actions/generate-arrears-evidence-pack/${caseId}`,
    parsed.data,
    language,
    undefined,
    30_000,
  );
  if (!result.ok) return { status: "refused", message: result.message };
  const pack = evidencePackSchema.safeParse(result.body);
  return pack.success ? { status: "done", pack: pack.data } : { status: "refused" };
}

export async function fetchEvidencePack(caseId: string, requestId: string, language: string): Promise<EvidencePack> {
  if (!ID.test(caseId) || !ID.test(requestId)) throw new Error("Invalid evidence pack id");
  return fetchBffPage(
    "arrears.evidence-pack.status",
    `/pages/arrears-evidence-pack/${caseId}/${requestId}` as `/pages/${string}`,
    evidencePackSchema,
    { language },
  );
}

export async function evidencePackDownload(documentId: string, language: string) {
  return downloadLink(documentId, language);
}

export async function requestEscalationSigning(
  caseId: string,
  kind: "plan" | "demand",
  draft: SavedDraft,
  form: FormData,
  language: string,
): Promise<ArrearsOutcome> {
  const rows = kind === "plan" ? draftInstalmentsSchema : reviewedRentSchema;
  const reviewed = rows.safeParse(draft.lines);
  const responseDays = kind === "demand" ? Number(form.get("responseDays")) : undefined;
  if (
    !ID.test(caseId) ||
    !ID.test(draft.id) ||
    !reviewed.success ||
    form.get("acknowledge") !== "on" ||
    (responseDays !== undefined &&
      (!Number.isInteger(responseDays) || responseDays < 5 || responseDays > 2_147_483_647))
  ) {
    return { status: "refused", message: undefined };
  }
  return outcomeOf(
    await postBffAction(
      "arrears.request-signing",
      `/actions/request-arrears-${kind}-signing/${caseId}`,
      {
        draftId: draft.id,
        reviewedLines: reviewed.data,
        acknowledgeDisclaimer: true,
        language: language.startsWith("en") ? "EN" : "FR",
        responseDays,
        introduction: kind === "demand" ? (draft.introduction ?? "") : undefined,
        closing: kind === "demand" ? (draft.closing ?? "") : undefined,
      },
      language,
    ),
  );
}

export async function recordEscalationDelivery(
  caseId: string,
  form: FormData,
  language: string,
): Promise<ArrearsOutcome> {
  const fields = proofFieldsSchema.safeParse(Object.fromEntries(form));
  const file = form.get("file");
  if (
    !ID.test(caseId) ||
    !fields.success ||
    !(file instanceof File) ||
    file.size < 1 ||
    file.size > MAX_DELIVERY_PROOF_BYTES ||
    !file.name ||
    file.name.length > 255
  ) {
    return { status: "refused", message: undefined };
  }
  return outcomeOf(
    await postBffAction(
      "arrears.record-delivery",
      `/actions/record-arrears-demand-delivery/${caseId}`,
      {
        ...fields.data,
        fileName: file.name,
        contentBase64: Buffer.from(await file.arrayBuffer()).toString("base64"),
      },
      language,
      undefined,
      30_000,
    ),
  );
}

export async function emailArrearsDemand(caseId: string, form: FormData, language: string): Promise<ArrearsOutcome> {
  const recipientId = form.get("recipientId");
  if (!ID.test(caseId) || typeof recipientId !== "string" || !ID.test(recipientId)) {
    return { status: "refused", message: undefined };
  }
  return outcomeOf(
    await postBffAction("arrears.email-demand", `/actions/email-arrears-demand/${caseId}`, { recipientId }, language),
  );
}

export async function openArrearsDemand(
  leaseId: string,
  caseId: string,
  confirmReceipt: boolean,
  language: string,
): Promise<string | null> {
  if (!ID.test(leaseId) || !ID.test(caseId)) return null;
  const result = await postBffAction(
    "arrears.open-demand",
    `/actions/open-tenant-arrears-demand/${leaseId}/${caseId}?confirmReceipt=${confirmReceipt}`,
    {},
    language,
  );
  if (!result.ok) return null;
  const link = z.object({ url: z.url({ protocol: /^https?$/ }) }).safeParse(result.body);
  return link.success ? link.data.url : null;
}
