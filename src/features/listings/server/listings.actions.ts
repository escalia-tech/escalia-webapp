"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import type { ListingOutcome } from "../schemas/listings.schema";
import {
  addPhoto,
  closeListing,
  createListing,
  pauseListing,
  publishListing,
  removePhoto,
  updateListing,
} from "./listings.service";

const UNIT_PAGE = appPage("/units/[unitId]");

function refresh(outcome: ListingOutcome): ListingOutcome {
  if (outcome.status === "done") revalidatePath(UNIT_PAGE, "page");
  return outcome;
}

export async function createListingAction(unitId: string): Promise<ListingOutcome> {
  return refresh(await createListing(unitId, await getLocale()));
}

export async function updateListingAction(listingId: string, form: FormData): Promise<ListingOutcome> {
  return refresh(await updateListing(listingId, form, await getLocale()));
}

export async function addPhotoAction(listingId: string, form: FormData): Promise<ListingOutcome> {
  return refresh(await addPhoto(listingId, form, await getLocale()));
}

export async function removePhotoAction(listingId: string, photoId: string): Promise<ListingOutcome> {
  return refresh(await removePhoto(listingId, photoId, await getLocale()));
}

export async function publishListingAction(listingId: string, acknowledged: boolean): Promise<ListingOutcome> {
  return refresh(await publishListing(listingId, acknowledged, await getLocale()));
}

export async function pauseListingAction(listingId: string): Promise<ListingOutcome> {
  return refresh(await pauseListing(listingId, await getLocale()));
}

export async function closeListingAction(listingId: string, rented: boolean): Promise<ListingOutcome> {
  return refresh(await closeListing(listingId, rented, await getLocale()));
}
