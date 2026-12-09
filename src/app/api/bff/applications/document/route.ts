import { fetchApplicationDocument } from "@/features/applications/server/application-document";

/** A proof of an application, stamped, for the landlord the applicant allowed (FR-APP-03 BR-4). */
export async function GET(request: Request): Promise<Response> {
  return fetchApplicationDocument(new URL(request.url).searchParams);
}
