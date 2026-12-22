import { reserveRepairMedia } from "@/features/repairs/server/repair-media.service";

/** Reserves a resumable upload of a repair photo or video. */
export async function POST(request: Request): Promise<Response> {
  return reserveRepairMedia(request);
}
