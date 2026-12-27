import { NextRequest, NextResponse } from "next/server";

import { afterEach, describe, expect, it, vi } from "vitest";

import { COOKIE_NAMES } from "@/lib/cookies";
import { mediaUploadOrigins, proxy, upgradesInsecureRequests } from "@/proxy";

// The language routing is next-intl's own; only the headers the proxy sets matter here.
vi.mock("next-intl/middleware", () => ({
  default: () => (request: NextRequest) => NextResponse.next({ request: { headers: request.headers } }),
}));

type Seen = { host?: string; proto?: string };

/** A request as the standalone server hands it over: its own listening address, the browser's Host and scheme. */
function requestOf(url: string, seen: Seen = {}): NextRequest {
  const headers: Record<string, string> = {};
  if (seen.host) headers.host = seen.host;
  if (seen.proto) headers["x-forwarded-proto"] = seen.proto;
  return new NextRequest(url, { headers });
}

function cspOf(request: NextRequest): string {
  return proxy(request).headers.get("content-security-policy") ?? "";
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("proxy: upgrading requests to HTTPS", () => {
  it.each<[string, Seen]>([
    ["http://localhost:3000/login", {}],
    ["http://0.0.0.0:3000/login", { host: "localhost:3000", proto: "http" }],
    ["http://0.0.0.0:3000/login", { host: "127.0.0.1:3000", proto: "http" }],
    ["http://0.0.0.0:3000/login", { host: "[::1]:3000", proto: "http" }],
    ["http://0.0.0.0:3000/login", { host: "app.localhost:3000" }],
  ])("is not asked for over plain HTTP on a loopback host, where WebKit would lose every asset: %s %o", (url, seen) => {
    expect(upgradesInsecureRequests(requestOf(url, seen))).toBe(false);
    expect(cspOf(requestOf(url, seen))).not.toContain("upgrade-insecure-requests");
  });

  it.each<[string, Seen]>([
    ["http://0.0.0.0:3000/login", { host: "app.escalia.example", proto: "https" }],
    ["http://0.0.0.0:3000/login", { host: "localhost:3000", proto: "https, http" }],
    ["https://localhost:3000/login", {}],
    ["http://app.escalia.example/login", {}],
    ["http://0.0.0.0:3000/login", { host: "bad host", proto: "http" }],
  ])("is asked for everywhere else: %s %o", (url, seen) => {
    expect(upgradesInsecureRequests(requestOf(url, seen))).toBe(true);
    expect(cspOf(requestOf(url, seen))).toContain("upgrade-insecure-requests");
  });

  it("is never asked for by the dev server, which loosens scripts, styles and connections for hot reload", () => {
    vi.stubEnv("NODE_ENV", "development");

    const csp = cspOf(requestOf("https://app.escalia.example/login"));

    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("connect-src 'self' ws: wss:");
  });

  it("keeps styles to the nonce and known hashes outside the dev server", () => {
    const csp = cspOf(requestOf("https://app.escalia.example/login"));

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

describe("M2: the browser may send files to Media's storage (CSP connect-src)", () => {
  it("names the configured storage origins in connect-src", () => {
    vi.stubEnv("ESCALIA_MEDIA_UPLOAD_ORIGINS", "https://media.example.test");
    expect(cspOf(requestOf("https://app.escalia.example/login"))).toContain(
      "connect-src 'self' https://media.example.test",
    );
  });

  it("keeps plain http(s) origins only, once each", () => {
    expect(mediaUploadOrigins(undefined)).toBe("");
    expect(
      mediaUploadOrigins(
        "https://media.s3.ca-central-1.amazonaws.com http://s3.localhost:19167 https://media.s3.ca-central-1.amazonaws.com" +
          " ftp://x.test https://a.test/path https://b.test/?q=1 not-a-url",
      ),
    ).toBe(" https://media.s3.ca-central-1.amazonaws.com http://s3.localhost:19167");
  });
});
