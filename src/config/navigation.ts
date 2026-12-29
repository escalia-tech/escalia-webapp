import {
  BarChart3,
  Building2,
  FileSignature,
  FileText,
  KeyRound,
  LayoutDashboard,
  type LucideIcon,
  Scale,
  Settings,
  Upload,
  Wallet,
  Wrench,
} from "lucide-react";

import type { Capabilities, CapabilityFlag } from "@/config/capabilities";

/**
 * Application navigation. `status: "planned"` items point to a translated placeholder page with an
 * explicit "coming soon" state: no fake actions, no invented workflow (docs/product/PRODUCT_SPECIFICATION.md).
 * Hiding an item here is NOT an access-control mechanism; authorisation is enforced server-side.
 */

export type NavKey =
  | "dashboard"
  | "buildings"
  | "rules"
  | "imports"
  | "leases"
  | "tenant"
  | "payments"
  | "maintenance"
  | "documents"
  | "reports"
  | "settings";

export interface NavItem {
  key: NavKey;
  href: `/${string}`;
  icon: LucideIcon;
  status: "available" | "planned";
  /**
   * Who the entry is for (page model section 4: the menu follows the person's memberships, never a role picker).
   * `landlord`: owners and co-owners of the organization; `party`: tenants, occupants and guarantors of a lease;
   * `all`: everyone signed in.
   */
  audience: "landlord" | "party" | "landlordOrParty" | "all";
  /** The read flag of the entry's area (ADR-0015): a member without it does not see the entry. */
  capability?: CapabilityFlag;
}

export const MAIN_NAV: readonly NavItem[] = [
  { key: "dashboard", href: "/dashboard", icon: LayoutDashboard, status: "available", audience: "landlord" },
  {
    key: "buildings",
    href: "/buildings",
    icon: Building2,
    status: "available",
    audience: "landlord",
    capability: "canReadBuildings",
  },
  {
    key: "leases",
    href: "/leases",
    icon: FileSignature,
    status: "available",
    audience: "landlord",
    capability: "canReadLeases",
  },
  { key: "tenant", href: "/tenant", icon: KeyRound, status: "available", audience: "party" },
  {
    key: "payments",
    href: "/payments",
    icon: Wallet,
    status: "available",
    audience: "landlord",
    capability: "canReadLedger",
  },
  {
    key: "maintenance",
    href: "/maintenance",
    icon: Wrench,
    status: "available",
    audience: "landlord",
    capability: "canReadMaintenance",
  },
  {
    key: "documents",
    href: "/documents",
    icon: FileText,
    status: "available",
    audience: "landlordOrParty",
    capability: "canReadDocuments",
  },
  {
    key: "reports",
    href: "/reports",
    icon: BarChart3,
    status: "planned",
    audience: "landlord",
    capability: "canReadLedger",
  },
  {
    key: "imports",
    href: "/imports",
    icon: Upload,
    status: "available",
    audience: "landlord",
    capability: "canReadImports",
  },
  // FR-TEN-06: the rules page is the landlord's guide; a tenant reads "Mes droits" from their lease pages instead.
  { key: "rules", href: "/rules", icon: Scale, status: "available", audience: "landlord" },
];

export const CONFIG_NAV: readonly NavItem[] = [
  { key: "settings", href: "/settings/profile", icon: Settings, status: "available", audience: "all" },
];

export const ALL_NAV: readonly NavItem[] = [...MAIN_NAV, ...CONFIG_NAV];

/** An organization the person can switch to, with their role in it (BFF `ShellOrganization`). */
export interface ShellOrganization {
  id: string;
  name: string;
  role: string;
}

/** What the signed-in person is, as far as the menu is concerned. */
export interface NavAudience {
  landlord: boolean;
  party: boolean;
  /**
   * What the person may do in the organization they work in (one flag per permission).
   * Undefined or null when unknown (no BFF: the labelled demo): nothing is then hidden.
   */
  capabilities?: Capabilities | null;
  /** Every organization of the person; the switcher shows only when there are several. */
  organizations?: readonly ShellOrganization[];
  /** The organization the person works in. */
  organizationId?: string | null;
}

/** What the shell knows of the person's organizations, when the BFF answered. */
export interface ShellAccess {
  organizations: readonly ShellOrganization[];
  organizationId?: string | null;
  capabilities?: Capabilities | null;
}

/** Roles that make a person a landlord or a lease party (escalia-bff `ShellUser.roles`). */
const LANDLORD_ROLES = new Set(["OWNER", "CO_OWNER"]);
const PARTY_ROLES = new Set(["TENANT", "OCCUPANT", "GUARANTOR"]);

/**
 * The menu audience from the shell roles. Unknown roles (no BFF: the labelled demo) keep the landlord menu, which
 * is what the demo data shows.
 */
export function navAudience(roles: readonly string[] | null, access?: ShellAccess | null): NavAudience {
  if (roles === null) return { landlord: true, party: false };
  if (!access) {
    return {
      landlord: roles.some((role) => LANDLORD_ROLES.has(role)),
      party: roles.some((role) => PARTY_ROLES.has(role)),
    };
  }
  return {
    // a member of any organization, whatever their role, works on the landlord side (ADR-0015)
    landlord: access.organizations.length > 0 || roles.some((role) => LANDLORD_ROLES.has(role)),
    party: roles.some((role) => PARTY_ROLES.has(role)),
    capabilities: access.capabilities ?? null,
    organizations: access.organizations,
    organizationId: access.organizationId ?? null,
  };
}

/**
 * Whether the person may do something in the organization they work in. Unknown flags (the demo) allow everything.
 * Hiding a button is not access control: the core refuses the call on its own.
 */
export function can(audience: NavAudience, flag: CapabilityFlag): boolean {
  return audience.capabilities == null || audience.capabilities[flag];
}

/** A person who is only a lease party has no landlord pages: their home is "Mes baux". */
export function homePath(audience: NavAudience): "/dashboard" | "/tenant" {
  return audience.party && !audience.landlord ? "/tenant" : "/dashboard";
}

/**
 * The entries one person sees. Hiding an entry is not access control: every page still checks on the server.
 * A planned module has no screen yet, so it stays out of the menu (a dead end in the primary menu costs trust);
 * its address still answers with the translated "coming soon" page.
 */
export function navFor(items: readonly NavItem[], audience: NavAudience): NavItem[] {
  const asLandlord = (item: NavItem) =>
    audience.landlord && (item.capability === undefined || can(audience, item.capability));
  return items.filter(
    (item) =>
      item.status === "available" &&
      (item.audience === "all" ||
        (item.audience === "landlordOrParty" && (asLandlord(item) || audience.party)) ||
        (item.audience === "landlord" && asLandlord(item)) ||
        (item.audience === "party" && audience.party)),
  );
}

/** Active when the pathname (without locale) equals or is nested under the item's section. */
export function isNavItemActive(pathnameWithoutLocale: string, item: NavItem): boolean {
  const section = item.key === "settings" ? "/settings" : item.href;
  return pathnameWithoutLocale === section || pathnameWithoutLocale.startsWith(`${section}/`);
}
