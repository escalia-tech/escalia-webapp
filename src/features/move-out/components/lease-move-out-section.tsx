import { SectionError } from "@/components/feedback/section-error";
import type { Loaded } from "@/server/bff-pages/sections";

import type { LeaseMoveOut } from "../schemas/move-out.schema";
import { LeaseMoveOutPanel } from "./lease-move-out";

/** Keeps an unavailable move-out case distinct from the normal no-case-yet response. */
export function LeaseMoveOutSection({
  loaded,
  today,
  title,
  creditCents,
}: {
  loaded: Loaded<LeaseMoveOut | undefined>;
  today: string;
  title: string;
  creditCents?: number;
}) {
  if (!loaded.ok) return <SectionError title={title} />;
  if (!loaded.value) return null;
  return <LeaseMoveOutPanel view={loaded.value} today={today} creditCents={creditCents} />;
}
