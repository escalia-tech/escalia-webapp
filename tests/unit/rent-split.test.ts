import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  parseProposal,
  rentSplitSchema,
  splitProblem,
  toStored,
  toTyped,
} from "@/features/leases/schemas/rent-split.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
vi.mock("@/server/config/env", () => ({ getServerEnv: () => ({ bffBaseUrl: "http://bff.test" }) }));

const LEASE = "0197a000-0000-7000-8000-000000000001";
const PROPOSAL = "0197a000-0000-7000-8000-000000000009";
const ANA = "0197a000-0000-7000-8000-000000000002";
const BEN = "0197a000-0000-7000-8000-000000000003";
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

function form(
  values: Record<string, string>,
  people: [string, string][] = [
    [ANA, "60"],
    [BEN, "40"],
  ],
) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  for (const [person, value] of people) {
    data.append("person", person);
    data.append("value", value);
  }
  return data;
}
const good = { mode: "PERCENT", effectiveFrom: "2027-05-01" };

describe("the rent split of a lease (FR-LEDG-05)", () => {
  beforeEach(() => revalidatePath.mockClear());

  it("reads the split, with hidden amounts and without a pending proposal", () => {
    const plan = {
      mode: "PERCENT",
      effectiveFrom: "2027-01-01",
      shares: [
        { personId: ANA, legalName: "Ana", value: 6000, shareCents: 60000 },
        { personId: BEN, legalName: "Ben" },
      ],
    };
    const split = rentSplitSchema.parse({ leaseId: LEASE, solidarity: "SOLIDARY", periodCents: 100000, current: plan });
    expect(split.current.shares[1]?.value).toBeUndefined();
    const waiting = rentSplitSchema.parse({
      leaseId: LEASE,
      solidarity: "JOINT",
      periodCents: 100000,
      current: plan,
      pending: { id: PROPOSAL, plan, proposedBy: ANA, acceptedBy: [ANA] },
    });
    expect(waiting.pending?.acceptedBy).toEqual([ANA]);
    expect(rentSplitSchema.safeParse({ leaseId: LEASE }).success).toBe(false);
  });

  it("turns what is typed into what is stored and back", () => {
    expect(toStored("33.33")).toBe(3333);
    expect(toStored(" 1250,5 ")).toBe(125050);
    expect(toStored("12.345")).toBeUndefined();
    expect(toStored("abc")).toBeUndefined();
    expect(toTyped(6000)).toBe("60.00");
  });

  it("reads the proposal form and names what is wrong", () => {
    expect(parseProposal(form(good), true)).toEqual({
      ok: true,
      body: {
        mode: "PERCENT",
        effectiveFrom: "2027-05-01",
        shares: [
          { personId: ANA, value: 6000 },
          { personId: BEN, value: 4000 },
        ],
      },
    });
    const agreed = parseProposal(form({ ...good, tenantsAgreed: "on" }), true);
    expect(agreed.ok && agreed.body.tenantsAgreed).toBe(true);
    const tenant = parseProposal(form({ ...good, tenantsAgreed: "on" }), false);
    expect(tenant.ok && tenant.body.tenantsAgreed).toBeUndefined();
    expect(parseProposal(form({ ...good, mode: "X" }), true)).toEqual({ ok: false, reason: "mode" });
    expect(parseProposal(form({ mode: "AMOUNT" }), true)).toEqual({ ok: false, reason: "day" });
    expect(parseProposal(form({ ...good, effectiveFrom: "demain" }), true)).toEqual({ ok: false, reason: "day" });
    expect(parseProposal(form(good, []), true)).toEqual({ ok: false, reason: "shares" });
    expect(
      parseProposal(
        form(good, [
          [ANA, "abc"],
          [BEN, "40"],
        ]),
        true,
      ),
    ).toEqual({ ok: false, reason: "shares" });
    expect(
      parseProposal(
        form(good, [
          ["nope", "60"],
          [BEN, "40"],
        ]),
        true,
      ),
    ).toEqual({ ok: false, reason: "shares" });
    const file = form(good, [[ANA, "60"]]);
    file.append("person", new Blob(["x"]));
    file.append("value", "40");
    expect(parseProposal(file, true)).toEqual({ ok: false, reason: "shares" });
  });

  it("tells the problem of an outcome", () => {
    expect(splitProblem({ status: "done" })).toBeUndefined();
    expect(splitProblem({ status: "invalid", reason: "day" })).toBe("day");
    expect(splitProblem({ status: "refused", message: undefined })).toBe("refused");
  });

  it("reads the split of the landlord or of the tenant, or null when the core cannot", async () => {
    const { fetchRentSplit } = await import("@/features/leases/server/rent-split.service");
    const body = {
      leaseId: LEASE,
      solidarity: "SOLIDARY",
      periodCents: 1,
      current: { mode: "PERCENT", effectiveFrom: "2027-01-01", shares: [] },
    };
    const ok = answer(200, body);
    vi.stubGlobal("fetch", ok);
    expect((await fetchRentSplit(LEASE, "fr-CA"))?.periodCents).toBe(1);
    expect((ok.mock.calls[0] as unknown as [URL])[0].pathname).toBe(`/pages/leases/${LEASE}/rent-split`);
    await fetchRentSplit(LEASE, "fr-CA", true);
    expect((ok.mock.calls[1] as unknown as [URL])[0].pathname).toBe(`/pages/tenant/leases/${LEASE}/rent-split`);
    vi.stubGlobal("fetch", answer(500, {}));
    expect(await fetchRentSplit(LEASE, "fr-CA")).toBeNull();
  });

  it("proposes a split as the landlord or as a tenant, and reports a refusal", async () => {
    const { proposeRentSplit } = await import("@/features/leases/server/rent-split.service");
    const fetcher = answer(201, {});
    vi.stubGlobal("fetch", fetcher);
    expect(await proposeRentSplit(LEASE, form(good), "fr-CA", false)).toEqual({ status: "done" });
    expect((fetcher.mock.calls[0] as unknown as [URL])[0].pathname).toBe(`/actions/propose-rent-split/${LEASE}`);
    await proposeRentSplit(LEASE, form(good), "fr-CA", true);
    expect((fetcher.mock.calls[1] as unknown as [URL])[0].pathname).toBe(`/actions/propose-tenant-rent-split/${LEASE}`);
    vi.stubGlobal("fetch", answer(422, { code: "ledger.split.total", detail: "Total" }));
    expect(await proposeRentSplit(LEASE, form(good), "fr-CA", false)).toEqual({ status: "refused", message: "Total" });
    expect(await proposeRentSplit("nope", form(good), "fr-CA", false)).toEqual({ status: "invalid", reason: "id" });
    expect(await proposeRentSplit(LEASE, form({ mode: "X" }), "fr-CA", false)).toEqual({
      status: "invalid",
      reason: "mode",
    });
  });

  it("accepts a proposal", async () => {
    const { acceptRentSplit } = await import("@/features/leases/server/rent-split.service");
    const fetcher = answer(200, {});
    vi.stubGlobal("fetch", fetcher);
    expect(await acceptRentSplit(LEASE, PROPOSAL, "fr-CA")).toEqual({ status: "done" });
    expect((fetcher.mock.calls[0] as unknown as [URL])[0].pathname).toBe(
      `/actions/accept-tenant-rent-split/${LEASE}/${PROPOSAL}`,
    );
    expect(await acceptRentSplit("nope", PROPOSAL, "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await acceptRentSplit(LEASE, "nope", "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    vi.stubGlobal("fetch", answer(404, {}));
    expect((await acceptRentSplit(LEASE, PROPOSAL, "fr-CA")).status).toBe("refused");
  });

  it("refreshes the page of the person only after a success", async () => {
    const { acceptRentSplitAction, proposeRentSplitAction } = await import(
      "@/features/leases/server/rent-split.actions"
    );
    vi.stubGlobal("fetch", answer(201, {}));
    await proposeRentSplitAction(LEASE, false, form(good));
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/leases/[leaseId]", "page");
    await proposeRentSplitAction(LEASE, true, form(good));
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/tenant/[leaseId]", "page");
    await acceptRentSplitAction(LEASE, PROPOSAL);
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/tenant/[leaseId]", "page");
    revalidatePath.mockClear();
    await proposeRentSplitAction(LEASE, false, form({ mode: "X" }));
    await acceptRentSplitAction("nope", PROPOSAL);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
