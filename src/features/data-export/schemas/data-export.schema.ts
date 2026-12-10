import { z } from "zod";

/** FR-TEN-07 BR-5: one export the signed-in person asked for; the core keeps it 7 days, then only the trace remains. */
export const dataExportSchema = z.object({
  id: z.uuid(),
  state: z.enum(["RECEIVED", "IN_PROGRESS", "DONE", "FAILED", "EXPIRED"]),
  requestedAt: z.string(),
  completedAt: z.string().nullish(),
  expiresAt: z.string().nullish(),
  sizeBytes: z.number().int().nonnegative().nullish(),
});

export const dataExportsSchema = z.object({
  items: z.array(dataExportSchema),
  nextAllowedAt: z.string().nullish(),
});

export type DataExport = z.infer<typeof dataExportSchema>;
export type DataExports = z.infer<typeof dataExportsSchema>;

export type DataExportOutcome = { status: "done" } | { status: "refused"; message: string | undefined };

/** An export the person can download now: built, and still within its 7 days. */
export function isDownloadable(item: DataExport, now: Date): boolean {
  return item.state === "DONE" && !!item.expiresAt && new Date(item.expiresAt).getTime() > now.getTime();
}

/** Whether the list should look again soon: an export is still being built. */
export function isWorking(exports: DataExports): boolean {
  return exports.items.some((item) => item.state === "RECEIVED" || item.state === "IN_PROGRESS");
}

/** A size a person reads: KB under a megabyte, MB above, one decimal. */
export function formatSize(bytes: number, locale: string): string {
  const mb = bytes / (1024 * 1024);
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  return mb >= 1 ? `${format.format(mb)} MB` : `${format.format(Math.max(bytes / 1024, 0.1))} KB`;
}
