export interface DraftInstalment {
  dueOn: string;
  amountCents: number;
}

function isoDay(value: Date) {
  return value.toISOString().slice(0, 10);
}

function calendarDay(text: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return undefined;
  const date = new Date(`${text}T12:00:00Z`);
  return Number.isNaN(date.getTime()) || isoDay(date) !== text ? undefined : date;
}

function monthAt(first: Date, offset: number) {
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth() + offset;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return isoDay(new Date(Date.UTC(year, month, Math.min(first.getUTCDate(), lastDay))));
}

/** FR-ARR-02 BR-1 and BR-2. Divide cents exactly and preserve the chosen day on shorter months. */
export function paymentPlanDraft(
  amount: string,
  count: number,
  firstOn: string,
  today: string,
  maximumCents: number,
): DraftInstalment[] {
  const dollars = amount.trim().replace(",", ".");
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(dollars) || !Number.isInteger(count) || count < 1 || count > 12) return [];
  const cents = Math.round(Number(dollars) * 100);
  if (cents < count || cents > maximumCents || firstOn < today) return [];
  const first = calendarDay(firstOn);
  if (!first) return [];
  const limit = calendarDay(today);
  if (!limit) return [];
  const base = Math.floor(cents / count);
  const remainder = cents % count;
  const dates = Array.from({ length: count }, (_, index) => ({
    dueOn: monthAt(first, index),
    amountCents: base + (index < remainder ? 1 : 0),
  }));
  const last = dates.at(-1);
  return last && last.dueOn <= monthAt(limit, 12) ? dates : [];
}
