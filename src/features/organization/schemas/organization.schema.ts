import { z } from "zod";

/** `GET /pages/organization` (escalia-bff `OrganizationPage`): the organization and its members (FR-PORT-01). */
export const organizationPageSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.enum(["OWNER", "CO_OWNER", "MANAGER", "ACCOUNTANT", "MAINTENANCE", "VIEWER"]),
  members: z.array(
    z.object({
      personId: z.string(),
      displayName: z.string(),
      role: z.enum(["OWNER", "CO_OWNER", "MANAGER", "ACCOUNTANT", "MAINTENANCE", "VIEWER"]),
      acceptedAt: z.string().nullish(),
    }),
  ),
  /** Hybrid OCR: the organization allows cloud OCR (Amazon Textract, Canada) for lease pages read badly. */
  cloudOcr: z.boolean().default(false),
  /** Whether this server can send pages to cloud OCR at all. */
  cloudOcrAvailable: z.boolean().default(false),
});

export type OrganizationPage = z.infer<typeof organizationPageSchema>;

/** The organization's name, as the core accepts it (1 to 120 characters). */
export const organizationNameSchema = z.string().trim().min(1).max(120);

/** `Invitation` of the core: what the owner sees once the link is sent. */
export const invitationSentSchema = z.object({ email: z.string(), expiresAt: z.string() });

/** A co-owner invitation link token, as the core accepts it (20 to 128 characters). */
export const coOwnerTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{20,128}$/);
