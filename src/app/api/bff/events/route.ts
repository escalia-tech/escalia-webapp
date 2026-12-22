import { relayLiveEvents } from "@/features/leases/server/live-events.service";

export const dynamic = "force-dynamic";

/** FR-COM-01 BR-12: the live-update stream of the signed-in person (Server-Sent Events). */
export function GET(request: Request): Promise<Response> {
  return relayLiveEvents(request);
}
