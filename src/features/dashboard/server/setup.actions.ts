"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { appPage } from "@/server/routes";

import { chooseSetup, type SetupChoice, type SetupOutcome } from "./setup.service";

export async function chooseSetupAction(choice: SetupChoice, step?: string): Promise<SetupOutcome> {
  const outcome = await chooseSetup(choice, step, await getLocale());
  if (outcome.status === "done") revalidatePath(appPage("/dashboard"), "page");
  return outcome;
}
