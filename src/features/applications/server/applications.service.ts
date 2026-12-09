import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type ApplicantFile,
  type ApplicationDetail,
  type ApplicationDraft,
  type ApplicationList,
  type ApplicationOutcome,
  applicantFileSchema,
  applicationDetailSchema,
  applicationListSchema,
  type ConsentPurpose,
  consentPurpose,
  isId,
  isSlug,
  isToken,
  parseAttach,
  parseDecision,
  parseDocument,
  parseDraft,
  parseHold,
  parseNote,
  parseRetention,
  parseStart,
  settingsSchema,
} from "../schemas/applications.schema";
import { keepToken, tokenHeader, tokenOf } from "./application-token";

type Result = Awaited<ReturnType<typeof postBffAction>>;

function outcomeOf(result: Result): ApplicationOutcome {
  return result.ok ? { status: "done" } : { status: "refused", message: result.message, code: result.code };
}

/** The file after an applicant's action, or why it did not go through. */
export type FileOutcome = ApplicationOutcome & { file?: ApplicantFile };

function fileOutcome(result: Result): FileOutcome {
  if (!result.ok) return outcomeOf(result);
  const parsed = applicantFileSchema.safeParse(result.body);
  return parsed.success ? { status: "done", file: parsed.data } : { status: "done" };
}

// ---- The applicant, without an account (FR-APP-02, FR-APP-03)

/** BR-11: the link is emailed; nothing else comes back but the id. */
export async function startApplication(slug: string, form: FormData, language: string): Promise<ApplicationOutcome> {
  if (!isSlug(slug)) return { status: "invalid", reason: "id" };
  const start = parseStart(form);
  if (!start.ok) return { status: "invalid", reason: start.reason };
  return outcomeOf(
    await postBffAction("applications.start", `/actions/public/start-application/${slug}`, start.body, language),
  );
}

/** The first visit through the email link: the address is verified and the token kept in a cookie. */
export async function openApplication(applicationId: string, token: string, language: string): Promise<FileOutcome> {
  if (!isId(applicationId) || !isToken(token)) return { status: "invalid", reason: "id" };
  const result = await postBffAction(
    "applications.verify",
    `/actions/public/verify-application/${applicationId}`,
    { token },
    language,
  );
  if (result.ok) await keepToken(applicationId, token);
  return fileOutcome(result);
}

/** "Mon dossier"; undefined when this browser has no valid link for it. */
export async function fetchMyApplication(applicationId: string, language: string): Promise<ApplicantFile | undefined> {
  const token = await tokenOf(applicationId);
  if (!token) return undefined;
  try {
    return await fetchBffPage("applications.mine", `/pages/public/applications/${applicationId}`, applicantFileSchema, {
      language,
      headers: tokenHeader(token),
    });
  } catch {
    return undefined;
  }
}

async function applicantAction(
  operation: string,
  applicationId: string,
  path: `/actions/public/${string}`,
  body: unknown,
  language: string,
): Promise<FileOutcome> {
  const token = await tokenOf(applicationId);
  if (!token) return { status: "invalid", reason: "session" };
  return fileOutcome(await postBffAction(operation, path, body, language, undefined, 60_000, tokenHeader(token)));
}

export async function saveApplication(
  applicationId: string,
  draft: ApplicationDraft,
  language: string,
): Promise<FileOutcome> {
  const parsed = parseDraft(draft);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return applicantAction(
    "applications.save",
    applicationId,
    `/actions/public/save-application/${applicationId}`,
    parsed.body,
    language,
  );
}

export async function addDocument(applicationId: string, form: FormData, language: string): Promise<FileOutcome> {
  const parsed = parseDocument(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  return applicantAction(
    "applications.document.add",
    applicationId,
    `/actions/public/add-application-document/${applicationId}`,
    parsed.body,
    language,
  );
}

export async function removeDocument(
  applicationId: string,
  documentId: string,
  language: string,
): Promise<FileOutcome> {
  if (!isId(documentId)) return { status: "invalid", reason: "id" };
  return applicantAction(
    "applications.document.remove",
    applicationId,
    `/actions/public/remove-application-document/${applicationId}/${documentId}`,
    {},
    language,
  );
}

export async function submitApplication(applicationId: string, language: string): Promise<FileOutcome> {
  return applicantAction(
    "applications.submit",
    applicationId,
    `/actions/public/submit-application/${applicationId}`,
    {},
    language,
  );
}

export async function withdrawApplication(applicationId: string, language: string): Promise<FileOutcome> {
  return applicantAction(
    "applications.withdraw",
    applicationId,
    `/actions/public/withdraw-application/${applicationId}`,
    {},
    language,
  );
}

/** FR-APP-03 BR-2: one purpose at a time, on the version of the text the applicant read. */
export async function grantConsent(
  applicationId: string,
  purpose: ConsentPurpose,
  textId: string,
  language: string,
): Promise<FileOutcome> {
  if (!consentPurpose.safeParse(purpose).success || !isId(textId)) return { status: "invalid", reason: "id" };
  return applicantAction(
    "applications.consent.grant",
    applicationId,
    `/actions/public/grant-application-consent/${applicationId}`,
    { purpose, consentTextId: textId },
    language,
  );
}

export async function withdrawConsent(
  applicationId: string,
  purpose: ConsentPurpose,
  language: string,
): Promise<FileOutcome> {
  if (!consentPurpose.safeParse(purpose).success) return { status: "invalid", reason: "id" };
  return applicantAction(
    "applications.consent.withdraw",
    applicationId,
    `/actions/public/withdraw-application-consent/${applicationId}/${purpose}`,
    {},
    language,
  );
}

/**
 * FR-TEN-05 BR-6, option A: "Joindre mon historique Escalia". The session is the applicant's own Escalia account in
 * this browser; the token proves the application. The core checks that the account's email is the application's.
 */
export async function attachRecord(applicationId: string, form: FormData, language: string): Promise<FileOutcome> {
  if (!isId(applicationId)) return { status: "invalid", reason: "id" };
  const parsed = parseAttach(form);
  if (!parsed.ok) return { status: "invalid", reason: parsed.reason };
  const token = await tokenOf(applicationId);
  if (!token) return { status: "invalid", reason: "session" };
  return fileOutcome(
    await postBffAction(
      "applications.rental-record.attach",
      `/actions/attach-rental-record/${applicationId}`,
      parsed.body,
      language,
      undefined,
      60_000,
      tokenHeader(token),
    ),
  );
}

// ---- The landlord

/** The applications section of a listing; undefined when it cannot be read (the unit page still shows). */
export async function fetchApplications(listingId: string, language: string): Promise<ApplicationList | undefined> {
  if (!isId(listingId)) return undefined;
  try {
    return await fetchBffPage("applications.list", `/pages/listings/${listingId}/applications`, applicationListSchema, {
      language,
    });
  } catch {
    return undefined;
  }
}

export async function fetchApplication(
  applicationId: string,
  language: string,
): Promise<ApplicationDetail | undefined> {
  if (!isId(applicationId)) return undefined;
  try {
    return await fetchBffPage("applications.detail", `/pages/applications/${applicationId}`, applicationDetailSchema, {
      language,
    });
  } catch {
    return undefined;
  }
}

export type DetailOutcome = ApplicationOutcome & { detail?: ApplicationDetail };

function detailOutcome(result: Result): DetailOutcome {
  if (!result.ok) return outcomeOf(result);
  const parsed = applicationDetailSchema.safeParse(result.body);
  return parsed.success ? { status: "done", detail: parsed.data } : { status: "done" };
}

export async function decide(applicationId: string, form: FormData, language: string): Promise<DetailOutcome> {
  if (!isId(applicationId)) return { status: "invalid", reason: "id" };
  const decision = parseDecision(form);
  if (!decision.ok) return { status: "invalid", reason: decision.reason };
  return detailOutcome(
    await postBffAction("applications.decide", `/actions/decide-application/${applicationId}`, decision.body, language),
  );
}

export async function addNote(applicationId: string, form: FormData, language: string): Promise<DetailOutcome> {
  if (!isId(applicationId)) return { status: "invalid", reason: "id" };
  const note = parseNote(form);
  if (!note.ok) return { status: "invalid", reason: note.reason };
  return detailOutcome(
    await postBffAction("applications.note", `/actions/add-application-note/${applicationId}`, note.body, language),
  );
}

export async function setHold(applicationId: string, form: FormData, language: string): Promise<DetailOutcome> {
  if (!isId(applicationId)) return { status: "invalid", reason: "id" };
  const hold = parseHold(form);
  if (!hold.ok) return { status: "invalid", reason: hold.reason };
  return detailOutcome(
    await postBffAction(
      "applications.hold",
      `/actions/set-application-legal-hold/${applicationId}`,
      hold.body,
      language,
    ),
  );
}

export async function releaseHold(applicationId: string, language: string): Promise<DetailOutcome> {
  if (!isId(applicationId)) return { status: "invalid", reason: "id" };
  return detailOutcome(
    await postBffAction(
      "applications.release",
      `/actions/release-application-legal-hold/${applicationId}`,
      {},
      language,
    ),
  );
}

export async function requestWaitlist(applicationId: string, language: string): Promise<DetailOutcome> {
  if (!isId(applicationId)) return { status: "invalid", reason: "id" };
  return detailOutcome(
    await postBffAction("applications.waitlist", `/actions/request-waitlist-consent/${applicationId}`, {}, language),
  );
}

export async function declineRemaining(listingId: string, language: string): Promise<ApplicationOutcome> {
  if (!isId(listingId)) return { status: "invalid", reason: "id" };
  return outcomeOf(
    await postBffAction(
      "applications.declineRest",
      `/actions/decline-remaining-applications/${listingId}`,
      {},
      language,
    ),
  );
}

/** BR-9: a lease draft with the applicants as tenants; the answer carries its id. */
export async function prepareLease(
  applicationId: string,
  language: string,
): Promise<ApplicationOutcome & { leaseId?: string }> {
  if (!isId(applicationId)) return { status: "invalid", reason: "id" };
  const result = await postBffAction(
    "applications.lease",
    `/actions/prepare-lease-from-application/${applicationId}`,
    {},
    language,
  );
  if (!result.ok) return outcomeOf(result);
  const body = result.body as { leaseId?: unknown };
  return typeof body.leaseId === "string" && isId(body.leaseId)
    ? { status: "done", leaseId: body.leaseId }
    : { status: "done" };
}

export async function fetchRetentionDays(language: string): Promise<number | undefined> {
  try {
    return (await fetchBffPage("applications.settings", "/pages/application-settings", settingsSchema, { language }))
      .retentionDays;
  } catch {
    return undefined;
  }
}

export async function saveRetentionDays(form: FormData, language: string): Promise<ApplicationOutcome> {
  const days = parseRetention(form);
  if (!days.ok) return { status: "invalid", reason: days.reason };
  return outcomeOf(
    await postBffAction("applications.settings.save", "/actions/save-application-settings", days.body, language),
  );
}
