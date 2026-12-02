/** Format an ISO calendar day without shifting it to the browser or property time zone. */
export function formatCalendarDate(day: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

/** Format an instant in the property's time zone, including its offset at the time of the event. */
export function formatPropertyInstant(instant: string, locale: string, timeZone = "UTC"): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    timeZoneName: "shortOffset",
  }).format(new Date(instant));
}
