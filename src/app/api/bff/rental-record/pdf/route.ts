import { fetchRentalRecordPdf } from "@/features/rental-record/server/rental-record.pdf";

/** The signed-in tenant's payment history, sealed (FR-TEN-05). */
export async function GET(request: Request): Promise<Response> {
  return fetchRentalRecordPdf(new URL(request.url).searchParams);
}
