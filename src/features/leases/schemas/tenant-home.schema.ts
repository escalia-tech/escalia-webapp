import { z } from "zod";

import { formatRooms, leaseFormSchema } from "./tal-form.schema";

/** "Mon logement" (FR-TEN-01 BR-13, BR-14): the unit as the lease holds it; an occupant gets no costs (BR-16). */
export const tenantHomeSchema = z.object({
  leaseId: z.string(),
  unitLabel: z.string(),
  street: z.string(),
  city: z.string(),
  postalCode: z.string(),
  dwelling: leaseFormSchema.shape.dwelling,
  services: leaseFormSchema.shape.services,
});
export type TenantHome = z.infer<typeof tenantHomeSchema>;

/** One line of the card: an i18n key under `leases.home`, its values, and free text the landlord typed. */
export type HomeFact = {
  key: string;
  values?: Record<string, string | number>;
  note?: string;
  items?: string[];
};

const PAID = ["HEATING", "HOT_WATER", "ELECTRICITY"] as const;

function present(text: string | null | undefined): string | undefined {
  const trimmed = text?.trim();
  return trimmed ? trimmed : undefined;
}

function places(key: string, place: { count: number; where?: string | null } | null | undefined): HomeFact[] {
  if (!place || place.count <= 0) return [];
  return [{ key, values: { count: place.count }, note: present(place.where) }];
}

function toggle(key: string, value: { enabled: boolean; note?: string | null } | null | undefined): HomeFact[] {
  if (!value) return [];
  return [{ key: `${key}.${value.enabled ? "yes" : "no"}`, note: present(value.note) }];
}

function dwellingFacts(dwelling: TenantHome["dwelling"]): HomeFact[] {
  if (!dwelling) return [];
  const facts: HomeFact[] = [];
  if (dwelling.rooms) facts.push({ key: "rooms", values: { rooms: formatRooms(dwelling.rooms) } });
  if (dwelling.habitationOnly === true) facts.push({ key: "habitationOnly" });
  const mixed = present(dwelling.mixedUse);
  if (dwelling.habitationOnly === false && mixed) facts.push({ key: "mixedUse", note: mixed });
  if (dwelling.condo === true) facts.push({ key: "condo" });
  facts.push(...places("parkingOutdoor", dwelling.parkingOutdoor));
  facts.push(...places("parkingIndoor", dwelling.parkingIndoor));
  facts.push(...places("storage", dwelling.storage));
  const accessories = present(dwelling.otherAccessories);
  if (accessories) facts.push({ key: "otherAccessories", note: accessories });
  if (dwelling.furnished === true) facts.push({ key: "furnished" });
  if (dwelling.appliances?.length) facts.push({ key: "appliances", items: [...dwelling.appliances] });
  const furniture = Object.entries(dwelling.furniture ?? {})
    .filter(([, count]) => count > 0)
    .map(([name]) => name);
  if (furniture.length > 0) facts.push({ key: "furniture", items: furniture });
  return facts;
}

function servicesFacts(services: TenantHome["services"]): HomeFact[] {
  if (!services) return [];
  const facts: HomeFact[] = [];
  for (const cost of PAID) {
    const payer = services.costs?.[cost];
    if (payer === "LANDLORD" || payer === "TENANT") facts.push({ key: `paid.${cost}.${payer}` });
  }
  const source = present(services.heatingSource);
  if (source) facts.push({ key: `heatingSource.${source}` });
  facts.push(...toggle("smokeFree", services.smokeFree));
  facts.push(...toggle("pets", services.pets));
  facts.push(...toggle("landAccess", services.landAccess));
  return facts;
}

/** The lines "Mon logement" shows, in the order of the TAL form; an empty value is left out, never shown as "no" (BR-14). */
export function homeFacts(home: TenantHome): { dwelling: HomeFact[]; services: HomeFact[] } {
  return { dwelling: dwellingFacts(home.dwelling), services: servicesFacts(home.services) };
}
