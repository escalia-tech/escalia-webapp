import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { homeFacts, type TenantHome, tenantHomeSchema } from "@/features/leases/schemas/tenant-home.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));

const ID = "0197a000-0000-7000-8000-000000000001";
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

const bare: TenantHome = {
  leaseId: ID,
  unitLabel: "Logement 5",
  street: "123 rue Exemple",
  city: "Montréal",
  postalCode: "H2X 1Y4",
  dwelling: null,
  services: null,
};

const keys = (facts: { key: string }[]) => facts.map((fact) => fact.key);

describe("Mon logement (FR-TEN-01 BR-13, BR-14)", () => {
  it("shows the lease's values in the TAL order", () => {
    const facts = homeFacts({
      ...bare,
      dwelling: {
        rooms: 4,
        habitationOnly: true,
        condo: true,
        parkingOutdoor: { count: 1, where: " Cour arrière " },
        parkingIndoor: { count: 0 },
        storage: { count: 2, where: null },
        otherAccessories: "Balcon",
        furnished: true,
        appliances: ["STOVE", "WASHER"],
        furniture: { TABLE: 1, BED: 0 },
      },
      services: {
        costs: { HEATING: "LANDLORD", HOT_WATER: "TENANT", GAS: "LANDLORD", ELECTRICITY: "OTHER" },
        heatingSource: "ELECTRICITY",
        smokeFree: { enabled: true },
        pets: { enabled: false, note: "Sauf poissons" },
        landAccess: { enabled: true, note: "  " },
      },
    });
    expect(keys(facts.dwelling)).toEqual([
      "rooms",
      "habitationOnly",
      "condo",
      "parkingOutdoor",
      "storage",
      "otherAccessories",
      "furnished",
      "appliances",
      "furniture",
    ]);
    expect(facts.dwelling[0]?.values).toEqual({ rooms: "4" });
    expect(homeFacts({ ...bare, dwelling: { rooms: 4.5 } }).dwelling[0]?.values).toEqual({ rooms: "4 1/2" });
    expect(facts.dwelling[3]).toEqual({ key: "parkingOutdoor", values: { count: 1 }, note: "Cour arrière" });
    expect(facts.dwelling[4]?.note).toBeUndefined();
    expect(facts.dwelling[7]?.items).toEqual(["STOVE", "WASHER"]);
    expect(facts.dwelling[8]?.items).toEqual(["TABLE"]);
    expect(keys(facts.services)).toEqual([
      "paid.HEATING.LANDLORD",
      "paid.HOT_WATER.TENANT",
      "heatingSource.ELECTRICITY",
      "smokeFree.yes",
      "pets.no",
      "landAccess.yes",
    ]);
    expect(facts.services[4]?.note).toBe("Sauf poissons");
    expect(facts.services[5]?.note).toBeUndefined();
  });

  it("hides what the lease leaves empty, never showing it as no", () => {
    expect(homeFacts(bare)).toEqual({ dwelling: [], services: [] });
    const facts = homeFacts({
      ...bare,
      dwelling: { rooms: 0, habitationOnly: false, mixedUse: " ", appliances: [], furniture: null },
      services: { costs: null, heatingSource: " " },
    });
    expect(facts).toEqual({ dwelling: [], services: [] });
    expect(keys(homeFacts({ ...bare, dwelling: { habitationOnly: false, mixedUse: "Bureau" } }).dwelling)).toEqual([
      "mixedUse",
    ]);
  });

  it("an occupant's view carries no costs (BR-16)", () => {
    const occupant = tenantHomeSchema.parse({ ...bare, services: { heatingSource: "GAS" } });
    expect(keys(homeFacts(occupant).services)).toEqual(["heatingSource.GAS"]);
  });
});

describe("fetchTenantHome", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reads the BFF page of the lease", async () => {
    const { fetchTenantHome } = await import("@/features/leases/server/leases.service");
    const fetcher = answer(200, { ...bare, dwelling: { rooms: 3 } });
    vi.stubGlobal("fetch", fetcher);
    expect((await fetchTenantHome(ID, "fr-CA")).dwelling?.rooms).toBe(3);
    expect(String((fetcher.mock.calls[0] as unknown[])[0])).toContain(`/pages/tenant/leases/${ID}/home`);
  });
});
