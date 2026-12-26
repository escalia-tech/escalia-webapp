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

describe("account sign-in (Tisseria)", () => {
  const account = { APP_ENV: "local", ESCALIA_SIGN_IN: "tisseria", ESCALIA_BFF_URL: "http://bff.test" };

  it("is offered only with ESCALIA_SIGN_IN=tisseria and a BFF", async () => {
    expect((await load(account)).getAuthProviderStatus().providerConfigured).toBe(true);
    expect((await load({ ...account, ESCALIA_BFF_URL: "" })).getAuthProviderStatus().providerConfigured).toBe(false);
    expect((await load({ ...account, ESCALIA_SIGN_IN: "" })).getAuthProviderStatus().providerConfigured).toBe(false);
  });

  it("opens an account session from its signed cookie, greeting the person by their email", async () => {
    const auth = await load({ ...account, DEMO_MODE_ENABLED: "false" });
    const { issueAccountSessionToken } = await import("@/server/session/account-session");
    token = issueAccountSessionToken("paul.martin@example.test");

    expect(await auth.getSession()).toEqual({
      kind: "account",
      id: "account",
      user: { displayName: "paul.martin", initials: "PM", email: "paul.martin@example.test" },
    });
  });

  it("ignores the account cookie when account sign-in is off, and a demo cookie is not an account session", async () => {
    const off = await load({ APP_ENV: "local", DEMO_MODE_ENABLED: "false" });
    const { issueAccountSessionToken } = await import("@/server/session/account-session");
    token = issueAccountSessionToken("paul@example.test");
    expect(await off.getSession()).toBeNull();

    const both = await load({ ...account, DEMO_MODE_ENABLED: "true" });
    token = both.issueDemoSessionToken();
    expect(await both.getSession()).toMatchObject({ kind: "demo" });
  });

  it("takes initials from a one-word address too", async () => {
    const auth = await load(account);
    expect(auth.accountUser("camille@example.test")).toEqual({
      displayName: "camille",
      initials: "CA",
      email: "camille@example.test",
    });
    expect(auth.accountUser("@example.test").displayName).toBe("@example.test");
  });
});
