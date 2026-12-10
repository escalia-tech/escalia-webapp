import { z } from "zod";

/** FR-TEN-07 BR-6: the word the person types to confirm an erasure. */
export const ERASE_WORD = "EFFACER";

/** The categories the core names in a preview or report; another one is shown as its code. */
export const CATEGORIES = [
  "PROFILE",
  "CONTACT_POINTS",
  "PUSH_SUBSCRIPTIONS",
  "PREFERENCES",
  "RENTAL_RECORD_NOTES",
  "LEASE_RECORDS",
  "AUDIT",
] as const;

export type Category = (typeof CATEGORIES)[number];

export function knownCategory(code: string): Category | null {
  return (CATEGORIES as readonly string[]).includes(code) ? (code as Category) : null;
}

export const REAUTHENTICATE = "auth.reauthentication_required";

export const erasureScopeSchema = z.enum(["ALL", "OPTIONAL"]);

const keptSchema = z.object({
  category: z.string(),
  reference: z.uuid().nullish(),
  until: z.string().nullish(),
});

export const erasureReportSchema = z.object({
  requestId: z.uuid(),
  scope: erasureScopeSchema,
  completedAt: z.string(),
  anonymized: z.array(z.object({ category: z.string(), count: z.number().int().nonnegative() })),
  kept: z.array(keptSchema),
  accountClosed: z.boolean(),
});

export const dataErasurePreviewSchema = z.object({
  canEraseAll: z.boolean(),
  blockers: z.array(z.object({ code: z.enum(["ACTIVE_LEASE", "ORGANIZATION_MEMBER"]), count: z.number().int() })),
  kept: z.array(keptSchema),
  lastReport: erasureReportSchema.nullish(),
});

export type ErasureScope = z.infer<typeof erasureScopeSchema>;
export type ErasureReport = z.infer<typeof erasureReportSchema>;
export type DataErasurePreview = z.infer<typeof dataErasurePreviewSchema>;
export type Kept = z.infer<typeof keptSchema>;

export type ErasureOutcome =
  | { status: "done"; report: ErasureReport }
  | { status: "reauthenticate" }
  | { status: "refused"; message: string | undefined };

/** The confirmation is the word itself, spaces around it forgiven, case not (the core checks the same). */
export function isWordTyped(text: string): boolean {
  return text.trim() === ERASE_WORD;
}

/** What stays identifiable, one line per category: the leases grouped, with the latest date (null wins: not known yet). */
export function keptByCategory(kept: Kept[]): { category: string; count: number; until: string | null }[] {
  const groups = new Map<string, { category: string; count: number; until: string | null; open: boolean }>();
  for (const item of kept) {
    const group = groups.get(item.category) ?? { category: item.category, count: 0, until: null, open: false };
    group.count += 1;
    if (!item.until) group.open = true;
    else if (!group.until || item.until > group.until) group.until = item.until;
    groups.set(item.category, group);
  }
  return [...groups.values()].map(({ category, count, until, open }) => ({
    category,
    count,
    until: open ? null : until,
  }));
}

/** Turns the BFF's answer into what the dialog shows. */
export function erasureOutcome(
  result: { ok: true; body: unknown } | { ok: false; code: string | undefined; message: string | undefined },
): ErasureOutcome {
  if (result.ok) return { status: "done", report: erasureReportSchema.parse(result.body) };
  if (result.code === REAUTHENTICATE) return { status: "reauthenticate" };
  return { status: "refused", message: result.message };
}
