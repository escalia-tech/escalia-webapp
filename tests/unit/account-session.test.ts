import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("account session token", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("SESSION_SECRET", "s".repeat(40));
  });
  afterEach(() => vi.unstubAllEnvs());

  const load = () => import("@/server/session/account-session");

  it("keeps the email and nothing else", async () => {
    const { issueAccountSessionToken, verifyAccountSessionToken } = await load();
    expect(verifyAccountSessionToken(issueAccountSessionToken("paul@example.test"))).toEqual({
      email: "paul@example.test",
    });
  });

  it("rejects missing, malformed, foreign, tampered and expired tokens", async () => {
    const { issueAccountSessionToken, verifyAccountSessionToken, ACCOUNT_SESSION_TTL_SECONDS } = await load();
    const now = Date.now();
    const token = issueAccountSessionToken("paul@example.test", now);
    const [, expires, email, signature] = token.split(".");
    expect(verifyAccountSessionToken(undefined)).toBeNull();
    expect(verifyAccountSessionToken("garbage")).toBeNull();
    expect(verifyAccountSessionToken(`v1.${expires}.${email}.${signature}`)).toBeNull();
    expect(verifyAccountSessionToken(`${token.slice(0, -2)}xx`)).toBeNull();
    expect(verifyAccountSessionToken(`a1.9999999999.${email}.${signature}`)).toBeNull();
    expect(verifyAccountSessionToken(`a1.${expires}.${email}.short`)).toBeNull();
    expect(verifyAccountSessionToken(token, now + (ACCOUNT_SESSION_TTL_SECONDS + 5) * 1000)).toBeNull();
  });

  it("rejects a non-integer expiry even when signed", async () => {
    const { verifyAccountSessionToken } = await load();
    const { createHmac } = await import("node:crypto");
    const payload = `a1.abc.${Buffer.from("a@b.test").toString("base64url")}`;
    const signature = createHmac("sha256", "s".repeat(40)).update(payload).digest("base64url");
    expect(verifyAccountSessionToken(`${payload}.${signature}`)).toBeNull();
  });

  it("outside production, signs with a per-process secret when SESSION_SECRET is unset", async () => {
    vi.stubEnv("SESSION_SECRET", "");
    const { issueAccountSessionToken, verifyAccountSessionToken } = await load();
    expect(verifyAccountSessionToken(issueAccountSessionToken("a@b.test"))).toEqual({ email: "a@b.test" });
  });

  it("in production, never signs or accepts without SESSION_SECRET", async () => {
    vi.stubEnv("SESSION_SECRET", "");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_ENV", "production");
    const { issueAccountSessionToken, verifyAccountSessionToken } = await load();
    expect(() => issueAccountSessionToken("a@b.test")).toThrow();
    expect(verifyAccountSessionToken("a1.1.x.y")).toBeNull();
  });
});
