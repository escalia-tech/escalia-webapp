import { describe, expect, it } from "vitest";

import { EnvironmentConfigError, parseServerEnv } from "@/server/config/env-schema";

describe("parseServerEnv", () => {
  it("applies safe local defaults", () => {
    const env = parseServerEnv({ NODE_ENV: "development" });
    expect(env.appEnv).toBe("local");
    expect(env.demoModeEnabled).toBe(true);
    expect(env.clientLoggingEnabled).toBe(false);
    expect(env.otelEnabled).toBe(false);
    expect(env.logFormat).toBe("pretty");
  });

  it("enables demo by default outside real production", () => {
    for (const appEnv of ["development", "test", "staging"] as const) {
      const nodeEnv = appEnv === "development" ? "development" : "production";
      expect(parseServerEnv({ NODE_ENV: nodeEnv, APP_ENV: appEnv }).demoModeEnabled).toBe(true);
    }
    expect(parseServerEnv({ NODE_ENV: "development" }).demoModeEnabled).toBe(true);
  });

  it("keeps demo on Vercel for every deployment tier", () => {
    for (const vercelEnv of ["preview", "production", "development"] as const) {
      expect(
        parseServerEnv({ NODE_ENV: "production", APP_ENV: "production", VERCEL: "1", VERCEL_ENV: vercelEnv })
          .demoModeEnabled,
      ).toBe(true);
    }
  });

  it("fails closed on self-hosted APP_ENV=production only", () => {
    expect(parseServerEnv({ NODE_ENV: "production", APP_ENV: "production" }).demoModeEnabled).toBe(false);
    expect(
      parseServerEnv({ NODE_ENV: "production", APP_ENV: "production", DEMO_MODE_ENABLED: "true" }).demoModeEnabled,
    ).toBe(false);
  });

  it("allows opting out with DEMO_MODE_ENABLED=false", () => {
    expect(parseServerEnv({ NODE_ENV: "development", DEMO_MODE_ENABLED: "false" }).demoModeEnabled).toBe(false);
  });

  it("production build defaults app env to production", () => {
    const env = parseServerEnv({ NODE_ENV: "production" });
    expect(env.appEnv).toBe("production");
    expect(env.isProduction).toBe(true);
    expect(env.demoModeEnabled).toBe(false);
    expect(env.logFormat).toBe("json");
  });

  it("sets Secure cookies on production builds, except the e2e build served over http (APP_ENV=test)", () => {
    expect(parseServerEnv({ NODE_ENV: "production" }).secureCookies).toBe(true);
    expect(parseServerEnv({ NODE_ENV: "production", APP_ENV: "staging" }).secureCookies).toBe(true);
    expect(parseServerEnv({ NODE_ENV: "production", APP_ENV: "test" }).secureCookies).toBe(false);
    expect(parseServerEnv({ NODE_ENV: "development" }).secureCookies).toBe(false);
  });

  it("rejects APP_ENV=local with NODE_ENV=production", () => {
    expect(() => parseServerEnv({ NODE_ENV: "production", APP_ENV: "local" })).toThrow(EnvironmentConfigError);
  });

  it("lists invalid variable names but never their values", () => {
    try {
      parseServerEnv({ NODE_ENV: "development", LOG_LEVEL: "super-secret-value", DEMO_SESSION_SECRET: "short" });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(EnvironmentConfigError);
      const config = error as EnvironmentConfigError;
      expect(config.invalidVariables).toEqual(expect.arrayContaining(["LOG_LEVEL", "DEMO_SESSION_SECRET"]));
      expect(config.message).not.toContain("super-secret-value");
      expect(config.message).not.toContain("short");
    }
  });

  it("treats empty strings as unset", () => {
    expect(parseServerEnv({ NODE_ENV: "development", LOG_LEVEL: "", APP_ENV: "" }).appEnv).toBe("local");
  });

  it("reads the BFF base URL when it is a URL, and leaves it out when blank", () => {
    expect(parseServerEnv({ ESCALIA_BFF_URL: "http://localhost:8081" }).bffBaseUrl).toBe("http://localhost:8081");
    expect(parseServerEnv({ ESCALIA_BFF_URL: " " }).bffBaseUrl).toBeUndefined();
    expect(() => parseServerEnv({ ESCALIA_BFF_URL: "not a url" })).toThrow(/ESCALIA_BFF_URL/);
  });

  it("turns account sign-in on only with the BFF, and in production only with a session secret", () => {
    const bff = { ESCALIA_SIGN_IN: "tisseria", ESCALIA_BFF_URL: "http://bff.test" };
    expect(parseServerEnv({ ...bff, APP_ENV: "local" }).accountSignInEnabled).toBe(true);
    expect(parseServerEnv({ ESCALIA_SIGN_IN: "tisseria", APP_ENV: "local" }).accountSignInEnabled).toBe(false);
    expect(parseServerEnv({ ...bff, NODE_ENV: "production", APP_ENV: "production" }).accountSignInEnabled).toBe(false);
    const secured = parseServerEnv({
      ...bff,
      NODE_ENV: "production",
      APP_ENV: "production",
      SESSION_SECRET: "s".repeat(40),
    });
    expect(secured.accountSignInEnabled).toBe(true);
    expect(secured.sessionSecret).toHaveLength(40);
    expect(() => parseServerEnv({ ESCALIA_SIGN_IN: "cognito" })).toThrow();
  });
});
