import "server-only";

import { z } from "zod";

import { fetchBffPage } from "@/server/bff-pages/client";

import { INVITATION_TOKEN } from "../schemas/leases.schema";

const previewSchema = z.object({
  state: z.enum(["OPEN", "EXPIRED", "USED"]),
  landlordName: z.string().nullish(),
  city: z.string().nullish(),
});

export function fetchInvitationPreview(token: string, language: string) {
  if (!INVITATION_TOKEN.test(token)) return Promise.resolve(undefined);
  return fetchBffPage("lease.invitation.preview", `/pages/invitation/${token}`, previewSchema, { language });
}
