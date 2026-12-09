import { beforeEach, describe, expect, it, vi } from "vitest";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));
vi.mock("@/server/config/env", () => ({ getServerEnv: () => ({ bffBaseUrl: "http://bff.test" }) }));

const answer = (status: number) => vi.fn(async () => new Response("{}", { status }));
const path = (fetcher: ReturnType<typeof answer>, call = 0) =>
  (fetcher.mock.calls[call] as unknown as [URL])[0].pathname;

describe("the choices about the setup checklist (FR-PORT-05 BR-3, BR-4)", () => {
  beforeEach(() => revalidatePath.mockClear());

  it("puts a step off, hides the card, shows it again and closes it", async () => {
    const { chooseSetup } = await import("@/features/dashboard/server/setup.service");
    const fetcher = answer(200);
    vi.stubGlobal("fetch", fetcher);
    expect(await chooseSetup("skip", "LEASE", "fr-CA")).toEqual({ status: "done" });
    expect(path(fetcher)).toBe("/actions/skip-setup-step");
    expect(JSON.parse(String((fetcher.mock.calls[0] as unknown as [URL, RequestInit])[1].body))).toEqual({
      step: "LEASE",
    });
    await chooseSetup("dismiss", undefined, "fr-CA");
    await chooseSetup("reopen", undefined, "fr-CA");
    await chooseSetup("complete", undefined, "fr-CA");
    expect([1, 2, 3].map((call) => path(fetcher, call))).toEqual([
      "/actions/dismiss-setup",
      "/actions/reopen-setup",
      "/actions/complete-setup",
    ]);
  });

  it("refuses a step it does not know and reports a refusal of the core", async () => {
    const { chooseSetup } = await import("@/features/dashboard/server/setup.service");
    expect(await chooseSetup("skip", "NOPE", "fr-CA")).toEqual({ status: "invalid" });
    expect(await chooseSetup("skip", undefined, "fr-CA")).toEqual({ status: "invalid" });
    vi.stubGlobal("fetch", answer(422));
    expect(await chooseSetup("dismiss", undefined, "fr-CA")).toEqual({ status: "refused" });
  });

  it("refreshes the dashboard only after a success", async () => {
    const { chooseSetupAction } = await import("@/features/dashboard/server/setup.actions");
    vi.stubGlobal("fetch", answer(200));
    await chooseSetupAction("skip", "LEASE");
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(app)/dashboard", "page");
    revalidatePath.mockClear();
    await chooseSetupAction("skip", "NOPE");
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
