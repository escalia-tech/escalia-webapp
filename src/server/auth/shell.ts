import "server-only";

import { z } from "zod";

import { CAPABILITY_FLAGS, type CapabilityFlag } from "@/config/capabilities";
import { fetchBffPage } from "@/server/bff-pages/client";
import { getServerEnv } from "@/server/config/env";

const shellSchema = z.object({
  user: z.object({ subject: z.string(), roles: z.array(z.string()) }),
  organizations: z
    .array(z.object({ id: z.string(), name: z.string(), role: z.string(), closed: z.boolean().default(false) }))
    .default([]),
  organizationId: z.string().nullish(),
  role: z.string().nullish(),
  capabilities: z
    .object(
      Object.fromEntries(CAPABILITY_FLAGS.map((flag) => [flag, z.boolean()])) as Record<CapabilityFlag, z.ZodBoolean>,
    )
    .nullish(),
});

/** What the BFF shell (`GET /pages/shell`) says about the signed-in person (ADR-0015). */
export type Shell = z.infer<typeof shellSchema>;

/**
 * The signed-in person from the BFF shell: roles, organizations, and what they may do in the one they work in.
 * Null when there is no BFF (the labelled demo) or it did not answer: the menu then keeps its default, and every page
 * still checks access on the server.
 */
export async function fetchShell(language: string): Promise<Shell | null> {
  if (!getServerEnv().bffBaseUrl) return null;
  try {
    return await fetchBffPage("shell.get", "/pages/shell", shellSchema, { language });
  } catch {
    return null;
  }
}

/** The signed-in person's roles from the BFF shell, used for audience-specific pages and menus. */
export async function fetchShellRoles(language: string): Promise<string[] | null> {
  return (await fetchShell(language))?.user.roles ?? null;
}

/**
 * FR-PORT-01 BR-1: a landlord who has just opened an account belongs to no organization yet and starts by creating one.
 * True only when the shell answered and lists none; a shell that did not answer says nothing.
 */
export function withoutOrganization(shell: Shell | null): boolean {
  return shell !== null && shell.organizations.length === 0;
}

/** FR-PORT-07: the organization the person works in, when it is closed; null otherwise. */
export function closedOrganization(shell: Shell | null): { id: string; name: string } | null {
  const current = shell?.organizations.find((organization) => organization.id === shell.organizationId);
  return current?.closed ? { id: current.id, name: current.name } : null;
}
