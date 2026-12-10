import { fetchDataExportFile } from "@/features/data-export/server/data-export.service";

/** FR-TEN-07 BR-5: the ZIP of one of the signed-in person's own exports. */
export async function GET(request: Request): Promise<Response> {
  return fetchDataExportFile(new URL(request.url).searchParams);
}
