import { NextRequest, NextResponse } from "next/server";

import { afterEach, describe, expect, it, vi } from "vitest";

import { COOKIE_NAMES } from "@/lib/cookies";
import { proxy, upgradesInsecureRequests } from "@/proxy";

// The language routing is next-intl's own; only the headers the proxy sets matter here.
vi.mock("next-intl/middleware", () => ({
  default: () => (request: NextRequest) => NextResponse.next({ request: { headers: request.headers } }),
}));

function cspOf(url: string): string {
  return proxy(new NextRequest(url)).headers.get("content-security-policy") ?? "";
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("proxy: upgrading requests to HTTPS", () => {
  it.each([
    "http://localhost:3000/login",
    "http://127.0.0.1:3000/login",
    "http://[::1]:3000/login",
    "http://app.localhost:3000/login",
  ])("is not asked for over plain HTTP on a loopback host, where WebKit would lose every asset: %s", (url) => {
    expect(upgradesInsecureRequests(new URL(url))).toBe(false);
    expect(cspOf(url)).not.toContain("upgrade-insecure-requests");
  });

  it.each(["https://app.escalia.example/login", "https://localhost:3000/login", "http://app.escalia.example/login"])(
    "is asked for everywhere else: %s",
    (url) => {
      expect(upgradesInsecureRequests(new URL(url))).toBe(true);
      expect(cspOf(url)).toContain("upgrade-insecure-requests");
    },
  );

  it("is never asked for by the dev server, which loosens scripts, styles and connections for hot reload", () => {
    vi.stubEnv("NODE_ENV", "development");

    const csp = cspOf("https://app.escalia.example/login");

    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("connect-src 'self' ws: wss:");
  });

  it("keeps styles to the nonce and known hashes outside the dev server", () => {
    const csp = cspOf("https://app.escalia.example/login");

    expect(csp).toMatch(/style-src 'self' 'nonce-[^']+' 'sha256-/);
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("connect-src 'self';");
  });
});

describe("proxy: legacy locale prefixes", () => {
  it("redirect to the clean path once and remember the language", () => {
    const response = proxy(new NextRequest("http://localhost/en-CA/login?returnTo=%2Fdashboard"));

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("http://localhost/login?returnTo=%2Fdashboard");
    expect(response.cookies.get(COOKIE_NAMES.locale)?.value).toBe("en-CA");
  });
});
