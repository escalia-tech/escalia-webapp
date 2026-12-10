import { z } from "zod";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9]{10}$/;
const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const NAME_MAX = 120;
export const EMAIL_MAX = 200;
export const PHONE_MAX = 30;
export const ADDRESS_MAX = 300;
export const MESSAGE_MAX = 1000;
export const CONTACT_MAX = 200;
export const PET_MAX = 60;
export const NOTE_MAX = 2000;
export const HOLD_MAX = 500;
/** Section 3: up to 4 adults apply together. */
export const MAX_CO_APPLICANTS = 3;
/** BR-4. */
export const MAX_DOCUMENTS = 5;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
/** FR-APP-06 BR-2. */
export const RETENTION_MIN = 7;
export const RETENTION_MAX = 90;

export const applicationState = z.enum([
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "ACCEPTED",
  "DECLINED",
  "WAITLISTED",
  "WITHDRAWN",
]);
export type ApplicationState = z.infer<typeof applicationState>;

export const PROOF_KINDS = ["RENT_PAYMENT", "LANDLORD_REFERENCE", "INCOME_ATTESTATION", "GUARANTOR"] as const;
export const proofKind = z.enum(PROOF_KINDS);
export type ProofKind = z.infer<typeof proofKind>;
/** The proofs that come with files (BR-4). */
export const DOCUMENT_KINDS = ["RENT_PAYMENT", "INCOME_ATTESTATION"] as const satisfies readonly ProofKind[];
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const consentPurpose = z.enum([
  "REFERENCE_CHECK",
  "PROOF_REVIEW",
  "GUARANTOR_CONTACT",
  "ESCALIA_HISTORY_SHARE",
  "WAITLIST_KEEP",
]);
export type ConsentPurpose = z.infer<typeof consentPurpose>;

export const DECLINE_REASONS = [
  "INSUFFICIENT_PROOF",
  "NEGATIVE_REFERENCE",
  "ASSIGNED_TO_OTHER",
  "MOVE_IN_DATE_MISMATCH",
  "APPLICATION_WITHDRAWN",
] as const;
export const declineReason = z.enum(DECLINE_REASONS);
export type DeclineReason = z.infer<typeof declineReason>;
export const decisionKind = z.enum(["ACCEPTED", "DECLINED", "WAITLISTED"]);
export type DecisionKind = z.infer<typeof decisionKind>;

const language = z.enum(["fr", "en"]);
const contact = z.object({ name: z.string(), contact: z.string() });
export type Contact = z.infer<typeof contact>;
const coApplicant = z.object({
  name: z.string(),
  email: z.string().nullish(),
  phone: z.string().nullish(),
  language,
});
export type CoApplicant = z.infer<typeof coApplicant>;

const draft = z.object({
  phone: z.string().nullish(),
  language: language.nullish(),
  moveInDate: z.string().nullish(),
  adultsCount: z.number().nullish(),
  pets: z.boolean().nullish(),
  petType: z.string().nullish(),
  smoker: z.boolean().nullish(),
  currentAddress: z.string().nullish(),
  currentSince: z.string().nullish(),
  coApplicants: z.array(coApplicant).default([]),
  proofKinds: z.array(proofKind).default([]),
  reference: contact.nullish(),
  guarantor: contact.nullish(),
  message: z.string().nullish(),
});
export type ApplicationDraft = z.infer<typeof draft>;

const documentSchema = z.object({
  id: z.string(),
  proofKind: z.enum(DOCUMENT_KINDS),
  fileName: z.string(),
  addedAt: z.string(),
});
export type ApplicationDocument = z.infer<typeof documentSchema>;

const consentText = z.object({
  id: z.string(),
  purpose: consentPurpose,
  version: z.number().int(),
  language,
  text: z.string(),
});
export type ConsentText = z.infer<typeof consentText>;

const consentState = z.object({
  purpose: consentPurpose,
  granted: z.boolean(),
  consentId: z.string().nullish(),
  grantedAt: z.string().nullish(),
  withdrawnAt: z.string().nullish(),
  acceptedText: consentText.nullish(),
});
export type ConsentState = z.infer<typeof consentState>;

const person = z.object({
  name: z.string(),
  email: z.string().nullish(),
  phone: z.string().nullish(),
  language,
  primary: z.boolean(),
});
export type ApplicantPerson = z.infer<typeof person>;

/** FR-TEN-05 BR-4: the whole months of the period shared; never single months. */
export const SHARE_PERIODS = ["LAST_12", "LAST_24", "ALL"] as const;
export type SharePeriod = (typeof SHARE_PERIODS)[number];

/** FR-TEN-05 BR-6: what the applicant attached of their Escalia history. */
const recordShare = z.object({
  period: z.enum(SHARE_PERIODS),
  includeRent: z.boolean(),
  sharedAt: z.string(),
  withdrawnAt: z.string().nullish(),
});
export type RecordShare = z.infer<typeof recordShare>;

const sharedMonth = z.object({
  month: z.string(),
  status: z.enum(["ON_TIME", "LATE_1_5", "LATE_6_PLUS", "PARTIAL", "NOT_TRACKED"]),
  dueOn: z.string().nullish(),
  dueCents: z.number().nullish(),
  receivedOn: z.string().nullish(),
  note: z.string().nullish(),
});

/** FR-TEN-05 BR-6, BR-7: the landlord's view; WITHDRAWN carries no month. */
const sharedRecord = z.object({
  state: z.enum(["SHARED", "WITHDRAWN"]),
  period: z.enum(SHARE_PERIODS).nullish(),
  includeRent: z.boolean().nullish(),
  generatedAt: z.string().nullish(),
  withdrawnAt: z.string().nullish(),
  tracked: z.number().nullish(),
  onTimeOrWithin5: z.number().nullish(),
  leases: z
    .array(
      z.object({
        city: z.string(),
        postalPrefix: z.string(),
        startMonth: z.string(),
        endMonth: z.string().nullish(),
        months: z.array(sharedMonth),
      }),
    )
    .default([]),
});
export type SharedRecord = z.infer<typeof sharedRecord>;

/** `ApplicantFile` of the core: what the applicant sees on "Mon dossier". */
export const applicantFileSchema = z.object({
  id: z.string(),
  listingSlug: z.string(),
  listingTitle: z.string(),
  state: applicationState,
  emailVerified: z.boolean(),
  applicant: person,
  draft,
  documents: z.array(documentSchema).default([]),
  consents: z.array(consentState).default([]),
  consentTexts: z.array(consentText).default([]),
  submittedAt: z.string().nullish(),
  decision: decisionKind.nullish(),
  declineReason: declineReason.nullish(),
  decidedAt: z.string().nullish(),
  waitlistRequested: z.boolean().default(false),
  waitlistKeptUntil: z.string().nullish(),
  retentionDays: z.number(),
  rentalRecordShare: recordShare.nullish(),
});
export type ApplicantFile = z.infer<typeof applicantFileSchema>;

const summary = z.object({
  id: z.string(),
  name: z.string(),
  moveInDate: z.string().nullish(),
  adultsCount: z.number().nullish(),
  proofKinds: z.array(proofKind).default([]),
  state: applicationState,
  submittedAt: z.string().nullish(),
  consents: z.array(consentState).default([]),
  anonymizedAt: z.string().nullish(),
});
export type ApplicationSummary = z.infer<typeof summary>;

/** `ApplicationList` of the core: the applications of a listing, for the landlord. */
export const applicationListSchema = z.object({
  listingId: z.string(),
  listingTitle: z.string(),
  listingState: z.string(),
  rented: z.boolean().default(false),
  items: z.array(summary),
  openCount: z.number(),
  retentionDays: z.number(),
  anonymizationOn: z.string().nullish(),
});
export type ApplicationList = z.infer<typeof applicationListSchema>;

const note = z.object({
  id: z.string(),
  text: z.string(),
  createdAt: z.string(),
  purpose: consentPurpose.nullish(),
  consentWithdrawnAt: z.string().nullish(),
});
export type ApplicationNote = z.infer<typeof note>;

/** `ApplicationDetail` of the core: one application, with only what the consents allow. */
export const applicationDetailSchema = z.object({
  id: z.string(),
  listingId: z.string(),
  listingTitle: z.string(),
  state: applicationState,
  submittedAt: z.string().nullish(),
  applicants: z.array(person),
  moveInDate: z.string().nullish(),
  adultsCount: z.number().nullish(),
  pets: z.boolean().nullish(),
  petType: z.string().nullish(),
  smoker: z.boolean().nullish(),
  currentAddress: z.string().nullish(),
  currentSince: z.string().nullish(),
  message: z.string().nullish(),
  proofKinds: z.array(proofKind).default([]),
  reference: contact.nullish(),
  guarantor: contact.nullish(),
  documents: z.array(documentSchema).nullish(),
  consents: z.array(consentState).default([]),
  criteria: z.array(z.object({ criterion: z.string(), evidence: z.array(proofKind).default([]) })).default([]),
  notes: z.array(note).default([]),
  decision: decisionKind.nullish(),
  declineReason: declineReason.nullish(),
  decidedAt: z.string().nullish(),
  leaseId: z.string().nullish(),
  rentalRecord: sharedRecord.nullish(),
  legalHoldReason: z.string().nullish(),
  legalHoldSince: z.string().nullish(),
  waitlistRequestedAt: z.string().nullish(),
  waitlistKeptUntil: z.string().nullish(),
  anonymizationOn: z.string().nullish(),
  anonymizedAt: z.string().nullish(),
});
export type ApplicationDetail = z.infer<typeof applicationDetailSchema>;

export const settingsSchema = z.object({ retentionDays: z.number() });

export type ApplicationProblem =
  | "id"
  | "name"
  | "email"
  | "phone"
  | "language"
  | "moveInDate"
  | "adultsCount"
  | "petType"
  | "address"
  | "currentSince"
  | "coApplicants"
  | "proofKinds"
  | "reference"
  | "guarantor"
  | "message"
  | "file"
  | "fileType"
  | "fileSize"
  | "decision"
  | "reason"
  | "note"
  | "hold"
  | "days"
  | "session"
  | "consent";

export type ApplicationOutcome =
  | { status: "done" }
  | { status: "invalid"; reason: ApplicationProblem }
  | { status: "refused"; message: string | undefined; code?: string | undefined };

export type Parse<T> = { ok: true; body: T } | { ok: false; reason: ApplicationProblem };

export function isId(value: string): boolean {
  return ID.test(value);
}

export function isSlug(value: string): boolean {
  return SLUG.test(value);
}

export function isToken(value: string): boolean {
  return TOKEN.test(value);
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export type StartBody = { name: string; email: string; phone: string | null; language: "fr" | "en" };

/** BR-11: only a name, an email, an optional phone and the language of the emails to start. */
export function parseStart(form: FormData): Parse<StartBody> {
  const name = text(form, "name");
  if (name.length === 0 || name.length > NAME_MAX) return { ok: false, reason: "name" };
  const email = text(form, "email");
  if (!EMAIL.test(email) || email.length > EMAIL_MAX) return { ok: false, reason: "email" };
  const phone = text(form, "phone");
  if (phone.length > PHONE_MAX) return { ok: false, reason: "phone" };
  const lang = text(form, "language");
  if (lang !== "fr" && lang !== "en") return { ok: false, reason: "language" };
  return { ok: true, body: { name, email, phone: phone || null, language: lang } };
}

function blank(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function cleanContact(value: Contact | null | undefined): Contact | null {
  if (!value) return null;
  const name = value.name.trim();
  const reach = value.contact.trim();
  if (name === "" && reach === "") return null;
  return { name, contact: reach };
}

function validDay(value: string | null): boolean {
  return value === null || (DAY.test(value) && !Number.isNaN(Date.parse(value)));
}

/**
 * BR-1: the fields of the form, and nothing else (BR-2: no SIN, date of birth, employer, children...). A partial draft
 * is fine; what is still missing is checked when the applicant sends it.
 */
export function parseDraft(input: ApplicationDraft): Parse<ApplicationDraft> {
  const moveInDate = blank(input.moveInDate);
  if (!validDay(moveInDate)) return { ok: false, reason: "moveInDate" };
  const currentSince = blank(input.currentSince);
  if (!validDay(currentSince)) return { ok: false, reason: "currentSince" };
  const adults = input.adultsCount ?? null;
  if (adults !== null && (!Number.isInteger(adults) || adults < 1 || adults > 10)) {
    return { ok: false, reason: "adultsCount" };
  }
  const phone = blank(input.phone);
  if (phone !== null && phone.length > PHONE_MAX) return { ok: false, reason: "phone" };
  const petType = blank(input.petType);
  if (petType !== null && petType.length > PET_MAX) return { ok: false, reason: "petType" };
  const address = blank(input.currentAddress);
  if (address !== null && address.length > ADDRESS_MAX) return { ok: false, reason: "address" };
  const message = blank(input.message);
  if (message !== null && message.length > MESSAGE_MAX) return { ok: false, reason: "message" };
  const coApplicants = input.coApplicants
    .map((co) => ({ ...co, name: co.name.trim(), email: blank(co.email), phone: blank(co.phone) }))
    .filter((co) => co.name !== "" || co.email !== null || co.phone !== null);
  if (
    coApplicants.length > MAX_CO_APPLICANTS ||
    coApplicants.some(
      (co) =>
        co.name === "" ||
        co.name.length > NAME_MAX ||
        (co.email === null && co.phone === null) ||
        (co.email !== null && !EMAIL.test(co.email)) ||
        (co.phone !== null && co.phone.length > PHONE_MAX),
    )
  ) {
    return { ok: false, reason: "coApplicants" };
  }
  const proofKinds = [...new Set(input.proofKinds)];
  const reference = cleanContact(input.reference);
  if (reference && (reference.name === "" || reference.contact === "" || reference.contact.length > CONTACT_MAX)) {
    return { ok: false, reason: "reference" };
  }
  const guarantor = cleanContact(input.guarantor);
  if (guarantor && (guarantor.name === "" || guarantor.contact === "" || guarantor.contact.length > CONTACT_MAX)) {
    return { ok: false, reason: "guarantor" };
  }
  return {
    ok: true,
    body: {
      phone,
      language: input.language ?? null,
      moveInDate,
      adultsCount: adults,
      pets: input.pets ?? null,
      petType: input.pets ? petType : null,
      smoker: input.smoker ?? null,
      currentAddress: address,
      currentSince,
      coApplicants,
      proofKinds,
      reference: proofKinds.includes("LANDLORD_REFERENCE") ? reference : null,
      guarantor: proofKinds.includes("GUARANTOR") ? guarantor : null,
      message,
    },
  };
}

/** BR-4: a PDF, JPEG or PNG of at most 10 MB, for a proof that comes with files. */
export function parseDocument(form: FormData): Parse<FormData> {
  const file = form.get("file");
  const kind = text(form, "proofKind");
  if (!(file instanceof File) || file.size === 0) return { ok: false, reason: "file" };
  if (!(DOCUMENT_KINDS as readonly string[]).includes(kind)) return { ok: false, reason: "proofKinds" };
  if (!(DOCUMENT_TYPES as readonly string[]).includes(file.type)) return { ok: false, reason: "fileType" };
  if (file.size > MAX_DOCUMENT_BYTES) return { ok: false, reason: "fileSize" };
  const body = new FormData();
  body.set("file", file, file.name);
  body.set("proofKind", kind);
  return { ok: true, body };
}

/** What is missing before sending (section 6), in the order the form asks; the core checks it again. */
export function missing(
  file: Pick<ApplicantFile, "draft" | "documents"> & Partial<Pick<ApplicantFile, "rentalRecordShare">>,
): ApplicationProblem | "documents" | undefined {
  const { draft: form, documents } = file;
  if (!form.moveInDate) return "moveInDate";
  if (!form.adultsCount) return "adultsCount";
  if (form.proofKinds.length === 0) return "proofKinds";
  if (form.proofKinds.includes("LANDLORD_REFERENCE") && !form.reference) return "reference";
  if (form.proofKinds.includes("GUARANTOR") && !form.guarantor) return "guarantor";
  const withFiles = new Set(documents.map((one) => one.proofKind));
  // FR-TEN-05 BR-6: the attached Escalia history is a proof of rent payment.
  if (shareActive(file.rentalRecordShare)) withFiles.add("RENT_PAYMENT");
  if (DOCUMENT_KINDS.some((kind) => form.proofKinds.includes(kind) && !withFiles.has(kind))) return "documents";
  return undefined;
}

/** FR-TEN-05 BR-6: an attached history still under its consent. */
export function shareActive(share: RecordShare | null | undefined): boolean {
  return share !== null && share !== undefined && !share.withdrawnAt;
}

/** The consent text names the period the applicant chose (text version 2, "{period}"). */
export function withPeriod(text: string, period: string): string {
  return text.replaceAll("{period}", period);
}

/** "Joindre mon historique Escalia": the period, the rent or not, and the text read. */
export function parseAttach(
  form: FormData,
): Parse<{ period: SharePeriod; includeRent: boolean; consentTextId: string }> {
  const period = SHARE_PERIODS.find((one) => one === text(form, "period"));
  const consentTextId = text(form, "consentTextId");
  if (!period || !ID.test(consentTextId)) return { ok: false, reason: "id" };
  if (form.get("agree") !== "on") return { ok: false, reason: "consent" };
  return { ok: true, body: { period, includeRent: form.get("includeRent") === "on", consentTextId } };
}

/** Whether the applicant may still change the form (section 9). */
export function editable(state: ApplicationState): boolean {
  return state === "DRAFT" || state === "SUBMITTED" || state === "UNDER_REVIEW";
}

/** The consent of a purpose as it stands, or undefined when never asked. */
export function consentOf(consents: ConsentState[], purpose: ConsentPurpose): ConsentState | undefined {
  return consents.find((one) => one.purpose === purpose);
}

/** BR-7: a decline needs a reason from the list; the other decisions take none. */
export function parseDecision(form: FormData): Parse<{ decision: DecisionKind; reason: DeclineReason | null }> {
  const decision = decisionKind.safeParse(text(form, "decision"));
  if (!decision.success) return { ok: false, reason: "decision" };
  if (decision.data !== "DECLINED") return { ok: true, body: { decision: decision.data, reason: null } };
  const reason = declineReason.safeParse(text(form, "reason"));
  if (!reason.success) return { ok: false, reason: "reason" };
  return { ok: true, body: { decision: "DECLINED", reason: reason.data } };
}

export function parseNote(form: FormData): Parse<{ text: string; purpose: ConsentPurpose | null }> {
  const value = text(form, "text");
  if (value === "" || value.length > NOTE_MAX) return { ok: false, reason: "note" };
  const purpose = consentPurpose.safeParse(text(form, "purpose"));
  return { ok: true, body: { text: value, purpose: purpose.success ? purpose.data : null } };
}

export function parseHold(form: FormData): Parse<{ reason: string }> {
  const reason = text(form, "reason");
  if (reason === "" || reason.length > HOLD_MAX) return { ok: false, reason: "hold" };
  return { ok: true, body: { reason } };
}

/** FR-APP-06 AC-4. */
export function parseRetention(form: FormData): Parse<{ retentionDays: number }> {
  const days = Number(text(form, "retentionDays"));
  if (!Number.isInteger(days) || days < RETENTION_MIN || days > RETENTION_MAX) return { ok: false, reason: "days" };
  return { ok: true, body: { retentionDays: days } };
}

/** The translation key (under `applications.problems`) of what went wrong, or undefined. */
export function applicationProblem(outcome: ApplicationOutcome): string | undefined {
  if (outcome.status === "done") return undefined;
  return outcome.status === "invalid" ? outcome.reason : "refused";
}

export function refusalMessage(outcome: ApplicationOutcome): string | undefined {
  return outcome.status === "refused" ? outcome.message : undefined;
}

/** The applications still waiting for a decision, oldest first, then the decided ones. */
export function ordered(items: ApplicationSummary[]): ApplicationSummary[] {
  const open = (state: ApplicationState) => state === "SUBMITTED" || state === "UNDER_REVIEW";
  return [...items].sort((a, b) => {
    if (open(a.state) !== open(b.state)) return open(a.state) ? -1 : 1;
    return (a.submittedAt ?? "").localeCompare(b.submittedAt ?? "");
  });
}
