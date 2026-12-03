import { previewLetter } from "@/features/leases/server/lease-letters.service";

/** The draft of a letter as a watermarked PDF, for the landlord who owns the lease. */
export async function POST(request: Request): Promise<Response> {
  return previewLetter(new URL(request.url).searchParams.get("leaseId"), await request.formData());
}
