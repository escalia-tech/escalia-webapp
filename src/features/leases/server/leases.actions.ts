"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { redirect } from "@/i18n/navigation";
import { appPage } from "@/server/routes";

import {
  type AcceptOutcome,
  acceptInvitation,
  addOccupant,
  type ChoiceOutcome,
  cancelLease,
  chooseLanguage,
  createLease,
  fetchClauseGProposal,
  type InviteOutcome,
  inviteParties,
  inviteTenantsWithoutAccount,
  type LeaseOutcome,
  type ProposalOutcome,
  type RequestOutcome,
  removeOccupant,
  requestEnglish,
  requestNewInvitation,
  saveParties,
  saveTerms,
} from "./leases.service";

export type LeaseFormState = LeaseOutcome | undefined;

async function finish(outcome: LeaseOutcome): Promise<LeaseOutcome> {
  if (outcome.status === "done") {
    revalidatePath(appPage("/leases"), "page");
    revalidatePath(appPage("/leases/[leaseId]"), "page");
  }
  return outcome;
}

/** The unit page posts here; a new draft opens on its own page. */
export async function createLeaseAction(unitId: string): Promise<LeaseFormState> {
  const locale = await getLocale();
  const outcome = await finish(await createLease(unitId, locale));
  if (outcome.status === "done" && outcome.leaseId) {
    redirect({ href: `/leases/${outcome.leaseId}` as `/${string}`, locale: locale as "fr-CA" | "en-CA" });
  }
  return outcome;
}

export async function savePartiesAction(
  leaseId: string,
  _previous: LeaseFormState,
  form: FormData,
): Promise<LeaseFormState> {
  return finish(await saveParties(leaseId, form, await getLocale()));
}

export async function addOccupantAction(
  leaseId: string,
  _previous: LeaseFormState,
  form: FormData,
): Promise<LeaseFormState> {
  return finish(await addOccupant(leaseId, form, await getLocale()));
}

export async function removeOccupantAction(leaseId: string, personId: string): Promise<LeaseOutcome> {
  return finish(await removeOccupant(leaseId, personId, await getLocale()));
}

/** Invites everyone pending on the lease, or one person when named (occupants are invited only by name). */
export async function inviteAction(leaseId: string, personId?: string): Promise<InviteOutcome> {
  const outcome = await inviteParties(leaseId, await getLocale(), personId);
  if (outcome.status === "sent") revalidatePath(appPage("/leases/[leaseId]"), "page");
  return outcome;
}

export async function inviteTenantsWithoutAccountAction(): Promise<InviteOutcome> {
  const outcome = await inviteTenantsWithoutAccount(await getLocale());
  if (outcome.status === "sent") revalidatePath(appPage("/leases"), "page");
  return outcome;
}

export type AcceptFormState = AcceptOutcome | undefined;

/** The invitation page posts here; a person who joined lands on their lease. */
export async function acceptInvitationAction(
  token: string,
  _previous: AcceptFormState,
  form: FormData,
): Promise<AcceptFormState> {
  const locale = await getLocale();
  const outcome = await acceptInvitation(token, form, locale);
  if (outcome.status === "joined") {
    revalidatePath(appPage("/tenant"), "page");
    redirect({ href: `/tenant/${outcome.leaseId}` as `/${string}`, locale: locale as "fr-CA" | "en-CA" });
  }
  return outcome;
}

export async function requestNewInvitationAction(token: string): Promise<RequestOutcome> {
  return requestNewInvitation(token, await getLocale());
}

export async function saveTermsAction(
  leaseId: string,
  _previous: LeaseFormState,
  form: FormData,
): Promise<LeaseFormState> {
  return finish(await saveTerms(leaseId, form, await getLocale()));
}

export async function cancelLeaseAction(leaseId: string): Promise<LeaseOutcome> {
  return finish(await cancelLease(leaseId, await getLocale()));
}

export async function clauseGProposalAction(leaseId: string): Promise<ProposalOutcome> {
  return fetchClauseGProposal(leaseId, await getLocale());
}

export async function requestEnglishAction(leaseId: string): Promise<LeaseOutcome> {
  const outcome = await requestEnglish(leaseId, await getLocale());
  if (outcome.status === "done") revalidatePath(appPage("/leases/[leaseId]"), "page");
  return outcome;
}

export async function chooseLanguageAction(leaseId: string, choice: string): Promise<ChoiceOutcome> {
  const outcome = await chooseLanguage(leaseId, choice, await getLocale());
  if (outcome.status === "chosen") revalidatePath(appPage("/tenant/[leaseId]"), "page");
  return outcome;
}
