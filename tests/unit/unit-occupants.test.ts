import { createElement, type ReactNode } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchLeases, fetchRepairs } = vi.hoisted(() => ({ fetchLeases: vi.fn(), fetchRepairs: vi.fn() }));

vi.mock("next-intl/server", () => ({
  getLocale: async () => "fr-CA",
  getTranslations: async (namespace: string) => (key: string) => {
    const labels: Record<string, string> = {
      "unitOccupants.title": "Occupants",
      "unitOccupants.description": "Personnes du bail en vigueur",
      "unitOccupants.none": "Aucun occupant.",
      "unitOccupants.noneHint": "Les occupants apparaîtront ici.",
      "unitOccupants.noContact": "Aucun moyen de contact",
      "unitOccupants.repairsTitle": "Travaux",
      "unitOccupants.repairsDescription": "Demandes de réparation pour ce logement.",
      "unitOccupants.noRepairs": "Aucune demande de réparation pour ce logement.",
      "roles.TENANT": "Locataire",
      "roles.OCCUPANT": "Occupant",
      "roles.GUARANTOR": "Caution",
    };
    return namespace === "leases" ? (labels[key] ?? key) : key;
  },
}));
vi.mock("@/features/leases/server/leases.service", () => ({ fetchLeases }));
vi.mock("@/features/repairs/server/repairs.service", () => ({ fetchRepairs }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children),
}));
vi.mock("@/features/leases/components/invitation-status", () => ({
  InvitationStatus: ({ state }: { state: { kind: string } }) =>
    createElement("span", { "data-invitation": state.kind }, state.kind),
}));
vi.mock("@/server/bff-pages/failure", () => ({ failureState: () => "unavailable" }));

beforeEach(() => {
  fetchRepairs.mockResolvedValue({ items: [], page: { page: 1, pageSize: 100, totalCount: 0 } });
  fetchLeases.mockResolvedValue([
    {
      id: "lease-1",
      status: "ACTIVE",
      parties: [
        {
          personId: "person-1",
          role: "TENANT",
          legalName: "Alex Tenant",
          email: "alex@example.test",
          joinedAt: "2026-12-20T12:00:00Z",
        },
        {
          personId: "person-2",
          role: "OCCUPANT",
          legalName: "Sam Occupant",
          email: "sam@example.test",
          invitedAt: new Date().toISOString(),
        },
        {
          personId: "person-3",
          role: "GUARANTOR",
          legalName: "Pat Guarantor",
          invitedAt: "2026-11-01T12:00:00Z",
          email: "pat@example.test",
        },
        { personId: "person-4", role: "TENANT", legalName: "No Email", email: null },
      ],
    },
    { id: "draft", status: "DRAFT", parties: [{ personId: "draft-person", role: "TENANT", legalName: "Draft" }] },
  ]);
});

describe("FR-PORT-02 AC-8: the unit occupant view shows the lease parties and invitation status", () => {
  it("shows tenant, occupant and guarantor invitation states and excludes a draft lease", async () => {
    const { UnitOccupants } = await import("@/features/leases/components/unit-occupants");
    const html = renderToStaticMarkup(await UnitOccupants({ unitId: "unit-1" }));

    expect(html).toContain("Alex Tenant");
    expect(html).toContain("Sam Occupant");
    expect(html).toContain("Pat Guarantor");
    expect(html).toContain("Locataire");
    expect(html).toContain("Occupant");
    expect(html).toContain("Caution");
    expect(html).toContain('data-invitation="joined"');
    expect(html).toContain('data-invitation="invited"');
    expect(html).toContain('data-invitation="expired"');
    expect(html).toContain('data-invitation="noEmail"');
    expect(html).not.toContain("Draft");
    expect(fetchLeases).toHaveBeenCalledWith("fr-CA", "unit-1");
    expect(html).toContain("Travaux");
    expect(html).toContain("Aucune demande de réparation pour ce logement.");
    expect(fetchRepairs).toHaveBeenCalledWith("landlord", 1, "fr-CA", "unit-1");
  });

  it("FR-PORT-02 AC-10: shows unit repair requests with a link and state instead of the empty state", async () => {
    fetchRepairs.mockResolvedValue({
      items: [
        {
          id: "repair-1",
          reference: "RP-00001",
          locationLabel: "Appartement 2",
          state: "RECEIVED",
        },
      ],
      page: { page: 1, pageSize: 100, totalCount: 1 },
    });
    const { UnitOccupants } = await import("@/features/leases/components/unit-occupants");
    const html = renderToStaticMarkup(await UnitOccupants({ unitId: "unit-1" }));

    expect(html).toContain("RP-00001");
    expect(html).toContain('href="/repairs/repair-1"');
    expect(html).not.toContain("Aucune demande de réparation pour ce logement.");
  });
});
