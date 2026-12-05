/** The tenant's views of a lease, FR-TEN-01 BR-15: "Mon logement" first (BR-13). */
export const TENANT_TABS = ["home", "lease", "payments", "documents", "rules"] as const;
export type TenantTab = (typeof TENANT_TABS)[number];

/** The views a party sees: an occupant has no lease or payments view (BR-16). */
export function tenantTabs(role: string): TenantTab[] {
  return role === "OCCUPANT" ? ["home", "documents", "rules"] : [...TENANT_TABS];
}

/** The view asked for in the address, or "Mon logement" when it is missing or not one of the party's views. */
export function parseTenantTab(raw: string | string[] | undefined, role: string): TenantTab {
  const asked = Array.isArray(raw) ? raw[0] : raw;
  return tenantTabs(role).find((tab) => tab === asked) ?? "home";
}

/** "4B, 1234 rue Fleury, Montréal": how the tenant recognizes their home. */
export function homeAddress(home: { unitLabel: string; street: string; city: string }): string {
  return `${home.unitLabel}, ${home.street}, ${home.city}`;
}
