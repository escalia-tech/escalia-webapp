import { fetchImportFileContent } from "@/features/imports/server/lease-files";

/** The kept PDF of a lease batch file, or one of its pages as an image (`?fileId=…&page=…`). */
export async function GET(request: Request): Promise<Response> {
  return fetchImportFileContent(new URL(request.url).searchParams);
}
