"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";

import { postBffAction } from "@/server/bff-pages/client";

/** The organization switcher: every later page and action works in the chosen organization (ADR-0015). */
export async function chooseOrganizationAction(organizationId: string): Promise<{ ok: boolean }> {
  const result = await postBffAction(
    "organization.choose",
    "/actions/choose-organization",
    { organizationId },
    await getLocale(),
  );
  if (result.ok) revalidatePath("/", "layout");
  return { ok: result.ok };
}
