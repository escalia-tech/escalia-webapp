import "server-only";

import { revalidatePath } from "next/cache";

import type { ShowingOutcome } from "../schemas/showings.schema";

/**
 * Route patterns, as the files are laid out under src/app: revalidatePath with "page" needs the locale segment and the
 * route group, or nothing is refreshed.
 */
export const LANDLORD_PAGES = [
  "/[locale]/(app)/units/[unitId]",
  "/[locale]/(app)/buildings/[id]",
  "/[locale]/(app)/buildings",
] as const;
export const TENANT_PAGES = ["/[locale]/(app)/tenant/[leaseId]"] as const;

/** After a change that succeeded, the pages that show showings and entry notices are read again. */
export function refresh(outcome: ShowingOutcome, pages: readonly string[]): ShowingOutcome {
  if (outcome.status === "done") {
    for (const page of pages) revalidatePath(page, "page");
  }
  return outcome;
}
