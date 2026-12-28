import "server-only";

import { z } from "zod";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type ClosureOutcome,
  closureOutcome,
  coOwnerTokenSchema,
  invitationSentSchema,
  type OrganizationClosure,
  type OrganizationPage,
  organizationClosureSchema,
  organizationNameSchema,
  organizationPageSchema,
} from "../schemas/organization.schema";

export type OrganizationOutcome =
  | { status: "saved" }
  | { status: "invalid" }
  | { status: "refused"; message: string | undefined };

/** The signed-in person's organization; throws `organization.missing` when they have none yet. */
export function fetchOrganization(language: string): Promise<OrganizationPage> {
  return fetchBffPage("organization.get", "/pages/organization", organizationPageSchema, { language });
}

/** Creates the person's organization (FR-PORT-01 BR-1). Without a name the core uses the person's full name. */
export async function createOrganization(name: string, language: string): Promise<OrganizationOutcome> {
  const trimmed = name.trim();
  if (trimmed !== "" && !organizationNameSchema.safeParse(trimmed).success) return { status: "invalid" };
  const body = trimmed === "" ? {} : { name: trimmed };
  const result = await postBffAction("organization.create", "/actions/create-organization", body, language);
  return result.ok ? { status: "saved" } : { status: "refused", message: result.message };
}

export async function renameOrganization(name: string, language: string): Promise<OrganizationOutcome> {
  const parsed = organizationNameSchema.safeParse(name);
  if (!parsed.success) return { status: "invalid" };
  const result = await postBffAction(
    "organization.rename",
    "/actions/rename-organization",
    { name: parsed.data },
    language,
  );
  return result.ok ? { status: "saved" } : { status: "refused", message: result.message };
}

/** Hybrid OCR: the owner allows or stops cloud OCR for the organization's lease imports (Law 25 consent). */
export async function setCloudOcr(allowed: boolean, language: string): Promise<OrganizationOutcome> {
  const result = await postBffAction("organization.cloudOcr", "/actions/set-cloud-ocr", { allowed }, language);
  return result.ok ? { status: "saved" } : { status: "refused", message: result.message };
}

export type InviteCoOwnerOutcome =
  | { status: "sent"; email: string; expiresAt: string | undefined }
  | { status: "invalid" }
  | { status: "rateLimited" }
  | { status: "refused"; message: string | undefined };

/** The owner invites a co-owner by email (FR-PORT-01 BR-15); the core sends the link, valid 7 days. */
export async function inviteCoOwner(email: string, language: string): Promise<InviteCoOwnerOutcome> {
  const parsed = z.email().max(254).safeParse(email.trim());
  if (!parsed.success) return { status: "invalid" };
  const result = await postBffAction(
    "organization.invite",
    "/actions/invite-co-owner",
    { email: parsed.data },
    language,
  );
  if (!result.ok && result.status === 429) return { status: "rateLimited" };
  if (!result.ok) return { status: "refused", message: result.message };
  const sent = invitationSentSchema.safeParse(result.body);
  return { status: "sent", email: parsed.data, expiresAt: sent.success ? sent.data.expiresAt : undefined };
}

/** The core's answers for a link that can no longer be used: 410 spent or past its 7 days, 404 unknown. */
const REFUSAL_REASONS: Partial<Record<number, "expired" | "notFound">> = { 410: "expired", 404: "notFound" };

export type AcceptCoOwnerOutcome =
  | { status: "joined" }
  | { status: "invalid" }
  | { status: "refused"; reason: "expired" | "notFound" | undefined; message: string | undefined };

/** The signed-in person accepts the link and becomes a co-owner. A spent or old link is 410, an unknown one 404. */
export async function acceptCoOwnerInvitation(token: string, language: string): Promise<AcceptCoOwnerOutcome> {
  if (!coOwnerTokenSchema.safeParse(token).success) return { status: "invalid" };
  const result = await postBffAction("organization.accept", "/actions/accept-invitation", { token }, language);
  if (result.ok) return { status: "joined" };
  return { status: "refused", reason: REFUSAL_REASONS[result.status], message: result.message };
}

/** FR-PORT-07: what closing the organization would do, or the closure and its grace period. */
export function fetchOrganizationClosure(language: string): Promise<OrganizationClosure> {
  return fetchBffPage("organization.closure", "/pages/organization/closure", organizationClosureSchema, { language });
}

/** FR-PORT-07 BR-4: the core checks the owner, the exact name, the recent sign-in and what blocks the closure. */
export async function closeOrganization(name: string, language: string): Promise<ClosureOutcome> {
  const result = await postBffAction("organization.close", "/actions/close-organization", { name }, language);
  return closureOutcome(result);
}

/** FR-PORT-07 BR-9: the owner reopens during the grace period. */
export async function reopenOrganization(language: string): Promise<ClosureOutcome> {
  const result = await postBffAction("organization.reopen", "/actions/reopen-organization", {}, language);
  return closureOutcome(result);
}
