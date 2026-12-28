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

/** FR-PORT-07: what stops the owner's closure. */
export const closureBlockerCodes = [
  "LEASE_IN_FORCE",
  "PAYMENT_PLAN_IN_FORCE",
  "ESCALATION_AWAITING_SIGNATURES",
] as const;

/** `GET /pages/organization/closure` (escalia-bff `OrganizationClosurePage`): the preview, or the closure. */
export const organizationClosureSchema = z.object({
  state: z.enum(["OPEN", "CLOSED", "ENDED"]),
  available: z.boolean(),
  canClose: z.boolean(),
  canReopen: z.boolean(),
  graceDays: z.number().int(),
  renterDays: z.number().int(),
  blockers: z.array(
    z.object({
      code: z.enum(closureBlockerCodes),
      items: z.array(z.object({ id: z.string(), label: z.string() })),
    }),
  ),
  counts: z.object({
    buildings: z.number().int(),
    units: z.number().int(),
    members: z.number().int(),
    renters: z.number().int(),
    documents: z.number().int(),
  }),
  closedAt: z.string().nullish(),
  graceEndsAt: z.string().nullish(),
  readableUntil: z.string().nullish(),
  closedBy: z.enum(["OWNER", "PLATFORM"]).nullish(),
});

export type OrganizationClosure = z.infer<typeof organizationClosureSchema>;

/** The closure is confirmed with the organization's exact name, spaces around it and case forgiven (as the core). */
export function isNameTyped(typed: string, name: string): boolean {
  return typed.trim().toLocaleLowerCase("fr-CA") === name.trim().toLocaleLowerCase("fr-CA") && typed.trim() !== "";
}

export const REAUTHENTICATE = "auth.reauthentication_required";

export type ClosureOutcome =
  | { status: "done"; closure: OrganizationClosure }
  | { status: "reauthenticate" }
  | { status: "refused"; message: string | undefined };

/** What the core answered to a closure or a reopening, as the screen shows it. */
export function closureOutcome(
  result: { ok: true; body: unknown } | { ok: false; code: string | undefined; message: string | undefined },
): ClosureOutcome {
  if (result.ok) return { status: "done", closure: organizationClosureSchema.parse(result.body) };
  if (result.code === REAUTHENTICATE) return { status: "reauthenticate" };
  return { status: "refused", message: result.message };
}
