"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { redirect } from "@/i18n/navigation";
import { appPage } from "@/server/routes";

import type { ClosureOutcome } from "../schemas/organization.schema";
import {
  type AcceptCoOwnerOutcome,
  acceptCoOwnerInvitation,
  closeOrganization,
  createOrganization,
  type InviteCoOwnerOutcome,
  inviteCoOwner,
  type OrganizationOutcome,
  renameOrganization,
  reopenOrganization,
  setCloudOcr,
} from "./organization.service";

export type OrganizationFormState = OrganizationOutcome | undefined;

/** The onboarding card posts here; once created, every page of the app can load the organization's data. */
export async function createOrganizationAction(
  _previous: OrganizationFormState,
  form: FormData,
): Promise<OrganizationFormState> {
  const outcome = await createOrganization(String(form.get("name") ?? ""), await getLocale());
  if (outcome.status === "saved") revalidatePath("/", "layout");
  return outcome;
}

export async function renameOrganizationAction(
  _previous: OrganizationFormState,
  form: FormData,
): Promise<OrganizationFormState> {
  const outcome = await renameOrganization(String(form.get("name") ?? ""), await getLocale());
  if (outcome.status === "saved") revalidatePath(appPage("/settings/organization"), "page");
  return outcome;
}

export type CloudOcrState = (OrganizationOutcome & { allowed: boolean }) | undefined;

/** The owner turns cloud OCR on or off; the form sends `allowed` as "true" or "false". */
export async function setCloudOcrAction(_previous: CloudOcrState, form: FormData): Promise<CloudOcrState> {
  const allowed = form.get("allowed") === "true";
  const outcome = await setCloudOcr(allowed, await getLocale());
  if (outcome.status === "saved") revalidatePath(appPage("/settings/organization"), "page");
  return { ...outcome, allowed };
}

export type InviteCoOwnerState = InviteCoOwnerOutcome | undefined;

export async function inviteCoOwnerAction(_previous: InviteCoOwnerState, form: FormData): Promise<InviteCoOwnerState> {
  return inviteCoOwner(String(form.get("email") ?? ""), await getLocale());
}

/** The invited person clicks "Rejoindre": once joined, they land on their new organization's settings. */
export async function acceptCoOwnerInvitationAction(token: string): Promise<AcceptCoOwnerOutcome> {
  const locale = await getLocale();
  const outcome = await acceptCoOwnerInvitation(token, locale);
  if (outcome.status === "joined") {
    revalidatePath("/", "layout");
    redirect({ href: "/settings/organization", locale: locale as "fr-CA" | "en-CA" });
  }
  return outcome;
}

/** FR-PORT-07: the owner closes the organization; every page then shows the closed page. */
export async function closeOrganizationAction(name: string): Promise<ClosureOutcome> {
  const outcome = await closeOrganization(name, await getLocale());
  if (outcome.status === "done") revalidatePath("/", "layout");
  return outcome;
}

/** FR-PORT-07 BR-9: the owner reopens; everything is as it was. */
export async function reopenOrganizationAction(): Promise<ClosureOutcome> {
  const outcome = await reopenOrganization(await getLocale());
  if (outcome.status === "done") revalidatePath("/", "layout");
  return outcome;
}
