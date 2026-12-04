import { fetchCalendar } from "@/features/showings/server/showings-calendar";

/** The calendar file of a booked visit, for the link of the confirmation email (FR-APP-07). */
export async function GET(request: Request): Promise<Response> {
  return fetchCalendar(new URL(request.url).searchParams);
}
