import { appendRepairMedia, repairMediaOffset } from "@/features/repairs/server/repair-media.service";

type Params = { params: Promise<{ organizationId: string; uploadId: string }> };

/** tus HEAD: the bytes already received, to resume an interrupted upload. */
export async function HEAD(_request: Request, { params }: Params): Promise<Response> {
  const { organizationId, uploadId } = await params;
  return repairMediaOffset(organizationId, uploadId);
}

/** tus PATCH: one chunk of the file at Upload-Offset. */
export async function PATCH(request: Request, { params }: Params): Promise<Response> {
  const { organizationId, uploadId } = await params;
  return appendRepairMedia(organizationId, uploadId, request);
}
