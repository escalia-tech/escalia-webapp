import "server-only";

import { fetchBffPage, postBffAction } from "@/server/bff-pages/client";

import {
  type DataErasurePreview,
  dataErasurePreviewSchema,
  type ErasureOutcome,
  type ErasureScope,
  erasureOutcome,
} from "../schemas/data-erasure.schema";

/** What erasing would do now for the signed-in person, and their last erasure. */
export function fetchDataErasurePreview(language: string): Promise<DataErasurePreview> {
  return fetchBffPage("me.data-erasure", "/pages/me/data-erasure", dataErasurePreviewSchema, { language });
}

/** The core checks the word, the recent sign-in and what stops a full erasure; refusals come back as outcomes. */
export async function eraseMyData(
  confirmation: string,
  scope: ErasureScope,
  language: string,
): Promise<ErasureOutcome> {
  const result = await postBffAction(
    "me.data-erasure.erase",
    "/actions/erase-my-data",
    { confirmation, scope },
    language,
  );
  return erasureOutcome(result);
}
