/** One month of rent due and received, in cents. A figure the source could not give is `null`, never zero. */
export interface MonthlyAmount {
  /** YYYY-MM */
  month: string;
  dueCents: number | null;
  receivedCents: number | null;
}
