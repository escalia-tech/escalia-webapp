import "server-only";

import { fetchBffPage } from "@/server/bff-pages/client";

import { renewalCalendarSchema } from "../schemas/arrears.schema";

export function fetchRenewalCalendar(language: string) {
  return fetchBffPage("renewals.calendar", "/pages/renewals", renewalCalendarSchema, { language });
}
