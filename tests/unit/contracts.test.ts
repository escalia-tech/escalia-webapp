import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildingContractsSchema,
  contractFieldProblem,
  parseContractForm,
  parseContractorForm,
  parseDollars,
  parseEndForm,
  parseShares,
} from "@/features/contracts/schemas/contracts.schema";
import {
  addContract,
  addContractor,
  endContract,
  fetchBuildingContracts,
  fetchContractors,
  updateContract,
} from "@/features/contracts/server/contracts.service";

vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => "ESCALIA_SESSION=abc", get: () => undefined }),
}));

const ID = "0197a000-0000-7000-8000-000000000001";
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};
const VALID = {
  category: "INSURANCE",
  startsOn: "2026-11-01",
  amount: "1 250,5",
  renewalKind: "AUTOMATIC",
  billingPeriod: "YEARLY",
  renewalMonths: "12",
  noticeDays: "60",
  taxesIncluded: "on",
  label: " Police ",
  requiredByText: "Règlement municipal 2020-12",
  contractorId: ID,
  endsOn: "2027-10-31",
};

describe("dollars typed by a person", () => {
  it("become whole cents, or nothing", () => {
    expect(parseDollars("1 250,5")).toBe(125050);
    expect(parseDollars("12.34")).toBe(1234);
    expect(parseDollars("7")).toBe(700);
    expect(parseDollars("0")).toBeUndefined();
    expect(parseDollars("-3")).toBeUndefined();
    expect(parseDollars("abc")).toBeUndefined();
  });
});

describe("the new-contract form", () => {
  it("maps validation failures to the field that can fix them", () => {
    expect(contractFieldProblem("category", "category")).toBe("category");
    expect(contractFieldProblem("contractor", "contractor")).toBe("contractor");
    expect(contractFieldProblem("label", "label")).toBe("label");
    expect(contractFieldProblem("startsOn", "startsOn")).toBe("startsOn");
    expect(contractFieldProblem("endsOn", "endsOn")).toBe("endsOn");
    expect(contractFieldProblem("amount", "amount")).toBe("amount");
    expect(contractFieldProblem("renewal", "renewalKind")).toBe("renewal");
    expect(contractFieldProblem("billing", "billingPeriod")).toBe("billing");
    expect(contractFieldProblem("endedOn", "endedOn")).toBe("endedOn");
    expect(contractFieldProblem("name", "name")).toBe("name");
    expect(contractFieldProblem("shares", "amount")).toBeUndefined();
    expect(contractFieldProblem("id", "category")).toBeUndefined();
    expect(contractFieldProblem("amount", "startsOn")).toBeUndefined();
  });

  it("is the body of the core, covering the whole building", () => {
    expect(parseContractForm(form(VALID), ID)).toEqual({
      ok: true,
      body: {
        category: "INSURANCE",
        startsOn: "2026-11-01",
        renewalKind: "AUTOMATIC",
        amountCents: 125050,
        billingPeriod: "YEARLY",
        taxesIncluded: true,
        buildings: [{ buildingId: ID, shareBp: 10000 }],
        contractorId: ID,
        label: "Police",
        requiredByText: "Règlement municipal 2020-12",
        endsOn: "2027-10-31",
        renewalMonths: 12,
        noticeDays: 60,
      },
    });
  });

  it("leaves out what was not filled, and the renewal terms of a contract that does not renew", () => {
    const parsed = parseContractForm(
      form({ ...VALID, renewalKind: "NONE", label: "", contractorId: "", endsOn: "" }),
      ID,
    );
    expect(parsed).toMatchObject({ ok: true });
    if (parsed.ok) {
      expect(Object.keys(parsed.body)).not.toEqual(
        expect.arrayContaining(["label", "contractorId", "endsOn", "renewalMonths", "noticeDays"]),
      );
      expect(parsed.body.taxesIncluded).toBe(true);
    }
    expect(parseContractForm(form({ ...VALID, taxesIncluded: "" }), ID)).toMatchObject({
      body: { taxesIncluded: false },
    });
  });

  it("requires a contractor except for insurance contracts", () => {
    expect(parseContractForm(form({ ...VALID, category: "SNOW_REMOVAL", contractorId: "" }), ID)).toEqual({
      ok: false,
      reason: "contractor",
    });
    expect(parseContractForm(form({ ...VALID, category: "INSURANCE", contractorId: "" }), ID)).toMatchObject({
      ok: true,
    });
  });

  it("requires a label when the contract category is Other", () => {
    expect(parseContractForm(form({ ...VALID, category: "OTHER", contractorId: ID, label: "" }), ID)).toEqual({
      ok: false,
      reason: "label",
    });
    expect(
      parseContractForm(form({ ...VALID, category: "OTHER", contractorId: ID, label: "Pool service" }), ID),
    ).toMatchObject({
      ok: true,
    });
  });

  it("keeps the landlord's required-by note as plain text and refuses more than 160 characters", () => {
    expect(parseContractForm(form({ ...VALID, requiredByText: "  règlement municipal  " }), ID)).toMatchObject({
      body: { requiredByText: "règlement municipal" },
    });
    expect(parseContractForm(form({ ...VALID, requiredByText: "x".repeat(161) }), ID)).toEqual({
      ok: false,
      reason: "requiredByText",
    });
  });

  it.each([
    ["category", { category: "X" }],
    ["startsOn", { startsOn: "01/11/2026" }],
    ["endsOn", { endsOn: "soon" }],
    ["amount", { amount: "" }],
    ["renewal", { renewalKind: "X" }],
    ["billing", { billingPeriod: "X" }],
  ])("refuses a bad %s", (reason, change) => {
    expect(parseContractForm(form({ ...VALID, ...change }), ID)).toEqual({ ok: false, reason });
  });

  it("reads a missing field as empty", () => {
    expect(parseContractForm(new FormData(), ID)).toEqual({ ok: false, reason: "category" });
  });
});

describe("the shares of a shared contract", () => {
  const OTHER = "0197a000-0000-7000-8000-000000000002";
  const THIRD = "0197a000-0000-7000-8000-000000000003";
  const shares = (fields: [string, string][]) => {
    const data = new FormData();
    for (const [name, value] of fields) data.append(name, value);
    return data;
  };

  it("are the whole contract for the one building, or equal with the remainder on this building", () => {
    expect(parseShares(new FormData(), ID)).toEqual([{ buildingId: ID, shareBp: 10000 }]);
    expect(
      parseShares(
        shares([
          ["buildingId", OTHER],
          ["buildingId", THIRD],
        ]),
        ID,
      ),
    ).toEqual([
      { buildingId: ID, shareBp: 3334 },
      { buildingId: OTHER, shareBp: 3333 },
      { buildingId: THIRD, shareBp: 3333 },
    ]);
    expect(
      parseShares(
        shares([
          ["buildingId", OTHER],
          ["buildingId", OTHER],
        ]),
        ID,
      ),
    ).toHaveLength(2);
  });

  it("follow the percentages typed, which must total 100 %", () => {
    expect(
      parseShares(
        shares([
          ["buildingId", OTHER],
          [`percent:${ID}`, "60,5"],
          [`percent:${OTHER}`, "39.5"],
        ]),
        ID,
      ),
    ).toEqual([
      { buildingId: ID, shareBp: 6050 },
      { buildingId: OTHER, shareBp: 3950 },
    ]);
    expect(
      parseShares(
        shares([
          ["buildingId", OTHER],
          [`percent:${ID}`, "60"],
          [`percent:${OTHER}`, "30"],
        ]),
        ID,
      ),
    ).toBeUndefined();
    expect(
      parseShares(
        shares([
          ["buildingId", OTHER],
          [`percent:${ID}`, "100"],
        ]),
        ID,
      ),
    ).toBeUndefined();
    expect(
      parseShares(
        shares([
          ["buildingId", OTHER],
          [`percent:${ID}`, "x"],
          [`percent:${OTHER}`, "100"],
        ]),
        ID,
      ),
    ).toBeUndefined();
  });

  it("refuse a contract whose shares do not add up", () => {
    const bad = form({ ...VALID, [`percent:${ID}`]: "50" });
    bad.append("buildingId", OTHER);
    bad.set(`percent:${OTHER}`, "10");
    expect(parseContractForm(bad, ID)).toEqual({ ok: false, reason: "shares" });
  });
});

describe("an edited contract (BR-11, AC-N3)", () => {
  const OTHER = "0197a000-0000-7000-8000-000000000002";
  it("covers only the buildings ticked, with their shares", () => {
    const data = form({ [`percent:${ID}`]: "60", [`percent:${OTHER}`]: "40" });
    data.append("buildingId", ID);
    data.append("buildingId", OTHER);
    expect(parseShares(data)).toEqual([
      { buildingId: ID, shareBp: 6000 },
      { buildingId: OTHER, shareBp: 4000 },
    ]);
  });

  it("needs at least one building", () => {
    expect(parseShares(new FormData())).toBeUndefined();
    expect(parseContractForm(form(VALID))).toEqual({ ok: false, reason: "shares" });
  });
});

describe("the end and contractor forms", () => {
  it("need a date, and a name", () => {
    expect(parseEndForm(form({ endedOn: "2026-12-31", note: " fin " }))).toEqual({
      ok: true,
      body: { endedOn: "2026-12-31", note: "fin" },
    });
    expect(parseEndForm(form({ endedOn: "2026-12-31" }))).toEqual({ ok: true, body: { endedOn: "2026-12-31" } });
    expect(parseEndForm(form({ endedOn: "" }))).toEqual({ ok: false });
    expect(parseContractorForm(form({ name: " Roy ", phone: "514", email: "a@b.c" }))).toEqual({
      ok: true,
      body: { name: "Roy", phone: "514", email: "a@b.c" },
    });
    expect(parseContractorForm(form({ name: "Roy" }))).toEqual({ ok: true, body: { name: "Roy" } });
    expect(parseContractorForm(form({ name: " " }))).toEqual({ ok: false });
    expect(parseContractorForm(form({ name: "x".repeat(121) }))).toEqual({ ok: false });
  });
});

describe("the contracts of a building", () => {
  const stubFetch = (status: number, body: unknown) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(body), { status })),
    );
  beforeEach(() => vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test"));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("reads the page and the contractors, and rejects a bad id before calling", async () => {
    const contract = {
      id: ID,
      category: "SNOW_REMOVAL",
      requiredByText: "Règlement municipal 2020-12",
      startsOn: "2026-11-01",
      renewalKind: "NONE",
      amountCents: 100,
      billingPeriod: "MONTHLY",
      state: "ACTIVE",
      monthlyCents: 100,
      buildings: [{ buildingId: ID, shareBp: 10000, monthlyCents: 100 }],
    };
    stubFetch(200, { items: [contract], costs: { monthlyCents: 100, contracts: 1 } });
    const page = await fetchBuildingContracts(ID, "fr-CA");
    expect(page.costs.contracts).toBe(1);
    expect(page.items[0]?.requiredByText).toBe("Règlement municipal 2020-12");
    expect(buildingContractsSchema.safeParse({ items: [], costs: { monthlyCents: 0, contracts: 0 } }).success).toBe(
      true,
    );
    stubFetch(200, { items: [{ id: ID, name: "Roy" }] });
    expect(await fetchContractors("fr-CA")).toEqual([{ id: ID, name: "Roy" }]);
    expect(() => fetchBuildingContracts("nope", "fr-CA")).toThrow();
  });

  it("sends the actions and tells what the core answered", async () => {
    stubFetch(201, {});
    expect(await addContract(ID, form(VALID), "fr-CA")).toEqual({ status: "saved" });
    expect(await endContract(ID, form({ endedOn: "2026-12-31" }), "fr-CA")).toEqual({ status: "saved" });
    expect(await addContractor(form({ name: "Roy" }), "fr-CA")).toEqual({ status: "saved" });
    const edited = form(VALID);
    edited.append("buildingId", ID);
    expect(await updateContract(ID, edited, "fr-CA")).toEqual({ status: "saved" });
    expect(String((vi.mocked(fetch).mock.calls.at(-1) as unknown[])[0])).toContain(
      `/actions/save-service-contract/${ID}`,
    );
    stubFetch(422, { code: "x", message: "no" });
    expect(await addContract(ID, form(VALID), "fr-CA")).toMatchObject({ status: "refused" });
    expect(await endContract(ID, form({ endedOn: "2026-12-31" }), "fr-CA")).toMatchObject({ status: "refused" });
    expect(await addContractor(form({ name: "Roy" }), "fr-CA")).toMatchObject({ status: "refused" });
    expect(await updateContract(ID, edited, "fr-CA")).toMatchObject({ status: "refused" });
  });

  it("refuses bad input without calling the BFF", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect(await addContract("nope", form(VALID), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await addContract(ID, form({}), "fr-CA")).toEqual({ status: "invalid", reason: "category" });
    expect(await endContract("nope", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await endContract(ID, form({}), "fr-CA")).toEqual({ status: "invalid", reason: "endedOn" });
    expect(await addContractor(form({}), "fr-CA")).toEqual({ status: "invalid", reason: "name" });
    expect(await updateContract("nope", form(VALID), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await updateContract(ID, form(VALID), "fr-CA")).toEqual({ status: "invalid", reason: "shares" });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
