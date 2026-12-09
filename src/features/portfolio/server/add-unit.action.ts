"use server";

import { revalidatePath } from "next/cache";

import { getLocale } from "next-intl/server";
import { z } from "zod";

import { postBffAction } from "@/server/bff-pages/client";
import { appPage } from "@/server/routes";

export type AddUnitState =
  | { status: "created" | "invalid" | "unavailable" }
  | { status: "refused"; message?: string }
  | null;

export async function addUnit(buildingId: string, _previous: AddUnitState, form: FormData): Promise<AddUnitState> {
  const parsed = z
    .object({ buildingId: z.uuid(), label: z.string().trim().min(1).max(20) })
    .safeParse({ buildingId, label: form.get("label") });
  if (!parsed.success) return { status: "invalid" };
  try {
    const result = await postBffAction(
      "units.add",
      `/actions/add-units/${buildingId}`,
      { label: parsed.data.label },
      await getLocale(),
    );
    if (!result.ok) return { status: "refused", message: result.message };
    revalidatePath(appPage("/buildings/[id]"), "page");
    return { status: "created" };
  } catch {
    return { status: "unavailable" };
  }
}
