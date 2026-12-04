import { z } from "zod";

const money = z.object({ amountCents: z.number().int(), currency: z.literal("CAD") });

/** A receipt of a payment (`Receipt` of the core, FR-LEDG-03): its PDF is in the lease vault. */
export const receiptSchema = z.object({
  id: z.string(),
  leaseId: z.string(),
  number: z.string(),
  paymentEntryId: z.string(),
  paymentDate: z.string(),
  amount: money,
  issuedAt: z.string(),
  documentId: z.string(),
  language: z.enum(["fr", "en"]),
  voidedAt: z.string().nullish(),
  voidReason: z.string().nullish(),
});
export type Receipt = z.infer<typeof receiptSchema>;

export const receiptListSchema = z.object({ items: z.array(receiptSchema) });
export type ReceiptList = z.infer<typeof receiptListSchema>;

/** The statement of rent paid by one tenant in a calendar year (`AnnualStatement` of the core). */
export const statementSchema = z.object({
  id: z.string(),
  leaseId: z.string(),
  personId: z.string(),
  year: z.number().int(),
  documentId: z.string(),
  generatedAt: z.string(),
  totalPaid: money,
});
export type Statement = z.infer<typeof statementSchema>;

export const statementListSchema = z.object({ items: z.array(statementSchema) });
export type StatementList = z.infer<typeof statementListSchema>;

export type ReceiptOutcome =
  | { status: "done" }
  | { status: "invalid"; reason: "id" | "year" }
  | { status: "refused"; message: string | undefined };

/** BR-6: a statement covers a calendar year that has ended, from 2000 on. */
export function parseYear(raw: FormDataEntryValue | null, currentYear: number): number | null {
  if (typeof raw !== "string" || !/^\d{4}$/.test(raw)) return null;
  const year = Number(raw);
  return year >= 2000 && year < currentYear ? year : null;
}

/** The years the landlord can ask for, newest first: the last five that have ended. */
export function statementYears(currentYear: number): number[] {
  return Array.from({ length: 5 }, (_, index) => currentYear - 1 - index).filter((year) => year >= 2000);
}
