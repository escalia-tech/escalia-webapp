import { afterEach, describe, expect, it, vi } from "vitest";

let token: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (token === undefined ? undefined : { value: token }) }),
}));

async function load(values: Record<string, string>) {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("DEMO_SESSION_SECRET", "x".repeat(40));
  for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
  return {
    ...(await import("@/server/auth/session")),
    ...(await import("@/server/session/demo-session")),
  };
}

afterEach(() => {
  token = undefined;
  vi.unstubAllEnvs();
});

describe("getAuthProviderStatus", () => {
  it("offers the demo entry only with a BFF to sign in to (UX audit C4)", async () => {
    const withBff = await load({ APP_ENV: "staging", DEMO_MODE_ENABLED: "true", ESCALIA_BFF_URL: "http://bff.test" });
    expect(withBff.getAuthProviderStatus()).toEqual({
      providerConfigured: false,
      demoAvailable: true,
      devSignInAvailable: false,
    });

    const without = await load({ APP_ENV: "staging", DEMO_MODE_ENABLED: "true", ESCALIA_BFF_URL: "" });
    expect(without.getAuthProviderStatus().demoAvailable).toBe(false);
  });
});

describe("getSession and requireSession", () => {
  it("open with a valid webapp session cookie", async () => {
    const auth = await load({ APP_ENV: "local", DEMO_MODE_ENABLED: "true" });
    token = auth.issueDemoSessionToken();

    expect(await auth.getSession()).toMatchObject({ kind: "demo", id: expect.any(String) });
    await expect(auth.requireSession()).resolves.toMatchObject({ kind: "demo" });
  });

  it("fail closed without a cookie, with a forged one, or with demo mode off", async () => {
    const auth = await load({ APP_ENV: "local", DEMO_MODE_ENABLED: "true" });
    expect(await auth.getSession()).toBeNull();
    await expect(auth.requireSession()).rejects.toMatchObject({ code: "auth.unauthenticated" });
    token = "v1.9999999999.nonce.forged";
    expect(await auth.getSession()).toBeNull();

    const off = await load({ APP_ENV: "local", DEMO_MODE_ENABLED: "false" });
    token = off.issueDemoSessionToken();
    expect(await off.getSession()).toBeNull();
  });
});
