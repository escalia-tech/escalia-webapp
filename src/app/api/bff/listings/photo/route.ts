import { fetchListingPhoto } from "@/features/listings/server/listing-photo";

/** A photo of a published listing, for the public page (FR-APP-01). */
export async function GET(request: Request): Promise<Response> {
  return fetchListingPhoto(new URL(request.url).searchParams);
}
