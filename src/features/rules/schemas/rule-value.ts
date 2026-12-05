/** Words the value needs, from `rules.values` (yes, no, days, months, range, between). */
export type RuleWords = (
  key: "yes" | "no" | "DAYS" | "MONTHS" | "HOURS" | "months" | "between",
  values?: Record<string, string | number>,
) => string;

const TIME = /^\d{2}:\d{2}$/;

function words(text: string): string {
  return text.replaceAll("_", " ").toLowerCase();
}

function record(value: Record<string, unknown>, say: RuleWords, locale: string): string {
  const number = (n: unknown) => new Intl.NumberFormat(locale).format(Number(n));
  if (
    typeof value.amount === "number" &&
    (value.unit === "DAYS" || value.unit === "MONTHS" || value.unit === "HOURS")
  ) {
    return say(value.unit, { count: value.amount });
  }
  if (typeof value.minMonths === "number" && typeof value.maxMonths === "number") {
    return say("months", { min: number(value.minMonths), max: number(value.maxMonths) });
  }
  return Object.entries(value)
    .map(([key, part]) => `${words(key)} : ${plain(part, say, locale)}`)
    .join(" · ");
}

function plain(value: unknown, say: RuleWords, locale: string): string {
  if (typeof value === "boolean") return say(value ? "yes" : "no");
  if (typeof value === "number") return new Intl.NumberFormat(locale).format(value);
  if (typeof value === "string") return TIME.test(value) || /[a-z]/.test(value) ? value : words(value);
  if (Array.isArray(value)) {
    if (value.length === 2 && value.every((part) => typeof part === "string" && TIME.test(part))) {
      return say("between", { from: value[0], to: value[1] });
    }
    return value.map((part) => plain(part, say, locale)).join(", ");
  }
  if (value && typeof value === "object") return record(value as Record<string, unknown>, say, locale);
  return "—";
}

/**
 * A rule's value in words a landlord reads (UX audit PR-10): "Oui", "10 jours", "1 à 2 mois", "09:00 à 21:00",
 * never JSON. Codes without a translation are shown in lower case without underscores.
 */
export function ruleValue(value: unknown, say: RuleWords, locale: string): string {
  return plain(value, say, locale);
}
