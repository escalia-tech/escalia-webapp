import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  dataErasurePreviewSchema,
  erasureOutcome,
  isWordTyped,
  keptByCategory,
  knownCategory,
} from "@/features/data-erasure/schemas/data-erasure.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
const env = { bffBaseUrl: "http://bff.test" as string | undefined, nodeEnv: "test" };
vi.mock("@/server/config/env", () => ({ getServerEnv: () => env }));

const LEASE = "0197a000-0000-7000-8000-0000000000f3";
const report = (scope: "ALL" | "OPTIONAL", accountClosed: boolean) => ({
  requestId: "0197a000-0000-7000-8000-0000000000f2",
  scope,
  completedAt: "2027-03-10T15:00:00Z",
  anonymized: [{ category: "PREFERENCES", count: 2 }],
  kept: [],
  accountClosed,
});
const answer = (status: number, body: unknown) =>
  vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  revalidatePath.mockClear();
  vi.unstubAllGlobals();
});

describe("FR-TEN-07 BR-6: Effacer mes données", () => {
  it("the word is EFFACER, spaces forgiven, case not", () => {
    expect(isWordTyped(" EFFACER ")).toBe(true);
    expect(isWordTyped("effacer")).toBe(false);
    expect(isWordTyped("")).toBe(false);
    expect(knownCategory("PROFILE")).toBe("PROFILE");
    expect(knownCategory("SOMETHING_NEW")).toBeNull();
  });

  it("what stays is grouped by category, with the latest date, or none while a lease has no end", () => {
    expect(
      keptByCategory([
        { category: "LEASE_RECORDS", reference: LEASE, until: "2031-06-30" },
        { category: "LEASE_RECORDS", reference: LEASE, until: "2034-06-30" },
        { category: "LEASE_RECORDS", reference: LEASE, until: "2032-06-30" },
        { category: "AUDIT", until: "2034-03-10" },
      ]),
    ).toEqual([
      { category: "LEASE_RECORDS", count: 3, until: "2034-06-30" },
      { category: "AUDIT", count: 1, until: "2034-03-10" },
    ]);
    expect(
      keptByCategory([
        { category: "LEASE_RECORDS", until: null },
        { category: "LEASE_RECORDS", until: "2034-06-30" },
      ]),
    ).toEqual([{ category: "LEASE_RECORDS", count: 2, until: null }]);
  });

  it("the BFF's answers become outcomes: report, sign in again, or the core's message", () => {
    expect(erasureOutcome({ ok: true, body: report("ALL", true) })).toEqual({
      status: "done",
      report: report("ALL", true),
    });
    expect(erasureOutcome({ ok: false, code: "auth.reauthentication_required", message: "x" })).toEqual({
      status: "reauthenticate",
    });
    expect(erasureOutcome({ ok: false, code: "identity.erasure.blocked", message: "Bail en cours" })).toEqual({
      status: "refused",
      message: "Bail en cours",
    });
    expect(
      dataErasurePreviewSchema.parse({
        canEraseAll: false,
        blockers: [{ code: "ACTIVE_LEASE", count: 1 }],
        kept: [{ category: "LEASE_RECORDS", reference: LEASE, until: null }],
        lastReport: null,
      }).blockers,
    ).toHaveLength(1);
  });

  it("optional data refreshes the page; a closed account does not; a bad scope never reaches the BFF", async () => {
    const { eraseMyDataAction } = await import("@/features/data-erasure/server/data-erasure.actions");
    const optional = answer(200, report("OPTIONAL", false));
    vi.stubGlobal("fetch", optional);
    expect(await eraseMyDataAction("EFFACER", "OPTIONAL")).toMatchObject({ status: "done" });
    expect(String(optional.mock.calls[0]?.[0])).toBe("http://bff.test/actions/erase-my-data");
    expect(revalidatePath).toHaveBeenLastCalledWith("/[locale]/(app)/settings/privacy", "page");

    revalidatePath.mockClear();
    vi.stubGlobal("fetch", answer(200, report("ALL", true)));
    expect(await eraseMyDataAction("EFFACER", "ALL")).toMatchObject({ status: "done" });
    expect(revalidatePath).not.toHaveBeenCalled();

    const never = answer(200, {});
    vi.stubGlobal("fetch", never);
    expect(await eraseMyDataAction("EFFACER", "EVERYTHING")).toEqual({ status: "refused", message: undefined });
    expect(never).not.toHaveBeenCalled();
  });

  it("the preview comes from the BFF page", async () => {
    const { fetchDataErasurePreview } = await import("@/features/data-erasure/server/data-erasure.service");
    vi.stubGlobal("fetch", answer(200, { canEraseAll: true, blockers: [], kept: [] }));
    expect((await fetchDataErasurePreview("fr-CA")).canEraseAll).toBe(true);
  });
});
