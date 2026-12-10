"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import { type ErasureOutcome, erasureScopeSchema } from "../schemas/data-erasure.schema";
import { eraseMyData } from "./data-erasure.service";

const PRIVACY_PAGE = appPage("/settings/privacy");

export async function eraseMyDataAction(confirmation: string, scope: string): Promise<ErasureOutcome> {
  const parsed = erasureScopeSchema.safeParse(scope);
  if (!parsed.success) return { status: "refused", message: undefined };
  const outcome = await eraseMyData(confirmation, parsed.data, await getLocale());
  // A closed account has no page to refresh: the session is gone and the report is shown from here.
  if (outcome.status === "done" && !outcome.report.accountClosed) revalidatePath(PRIVACY_PAGE, "page");
  return outcome;
}
