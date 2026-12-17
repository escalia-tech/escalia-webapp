import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** The two ways in: the demo entry (the seeded demo organization, UX audit C4) and the local fixture sign-in. */

const jar = new Map<string, string>();
const store = {
  get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
  set: vi.fn((name: string, value: string) => void jar.set(name, value)),
  delete: vi.fn((name: string) => void jar.delete(name)),
  toString: () => "",
};
vi.mock("next/headers", () => ({ cookies: async () => store, headers: async () => new Headers() }));
const getSession = vi.fn();
vi.mock("@/server/auth/session", () => ({ getSession: () => getSession() }));

const routeContext = { params: Promise.resolve({}) };
const origin = "http://localhost:3000";
const post = (path: string, body: unknown) =>
  new Request(origin + path, {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost:3000", origin },
    body: JSON.stringify(body),
  });
const bffSignIn = vi.fn(async (input: URL) => {
  if (input.pathname === "/pages/buildings") return Response.json({ items: [{ id: "building-1" }] });
  return new Response(null, {
    status: 204,
    headers: [
      ["set-cookie", "ESCALIA_SESSION=abc; Path=/; HttpOnly"],
      ["set-cookie", "XSRF-TOKEN=tok; Path=/"],
    ],
  });
});

function environment(values: Record<string, string>) {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("DEMO_SESSION_SECRET", "x".repeat(40));
  for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
}

beforeEach(() => {
  jar.clear();
  bffSignIn.mockClear();
  vi.stubGlobal("fetch", bffSignIn);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/bff/demo/session", () => {
  it("signs in to the BFF as the owner of the demo organization and opens the webapp session", async () => {
    environment({ APP_ENV: "staging", DEMO_MODE_ENABLED: "true", ESCALIA_BFF_URL: "http://bff.test" });
    const { POST } = await import("@/app/api/bff/demo/session/route");

    const response = await POST(post("/api/bff/demo/session", { locale: "en-CA", returnTo: "/leases" }), routeContext);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ redirectTo: "/leases" });
    const [url, init] = bffSignIn.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.href).toBe("http://bff.test/auth/dev/login");
    expect(init.body).toBe(JSON.stringify({ user: "landlord-1" }));
    expect(bffSignIn).toHaveBeenCalledTimes(2);
    expect(bffSignIn.mock.calls[1]?.[0].pathname).toBe("/pages/buildings");
    expect([...jar.keys()]).toEqual(["ESCALIA_SESSION", "XSRF-TOKEN", "escalia_demo_session"]);
  });

  it("goes to the dashboard by default", async () => {
    environment({ APP_ENV: "staging", DEMO_MODE_ENABLED: "true", ESCALIA_BFF_URL: "http://bff.test" });
    const { POST } = await import("@/app/api/bff/demo/session/route");

    const response = await POST(post("/api/bff/demo/session", { locale: "xx" }), routeContext);

    expect(await response.json()).toEqual({ redirectTo: "/dashboard" });
  });

  it("is refused without a BFF: there is no demo data in the webapp", async () => {
    environment({ APP_ENV: "staging", DEMO_MODE_ENABLED: "true", ESCALIA_BFF_URL: "" });
    const { POST } = await import("@/app/api/bff/demo/session/route");

    const response = await POST(post("/api/bff/demo/session", {}), routeContext);

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("demo.disabled");
    expect(bffSignIn).not.toHaveBeenCalled();
    expect(jar.size).toBe(0);
  });
});

describe("DELETE /api/bff/demo/session", () => {
  it("leaves both sessions", async () => {
    environment({ APP_ENV: "staging", DEMO_MODE_ENABLED: "true", ESCALIA_BFF_URL: "http://bff.test" });
    getSession.mockResolvedValue({
      kind: "demo",
      id: "abc12345",
      user: { displayName: "D", initials: "D", email: "" },
    });
    for (const name of ["escalia_demo_session", "ESCALIA_SESSION", "XSRF-TOKEN"]) jar.set(name, "x");
    const { DELETE } = await import("@/app/api/bff/demo/session/route");

    const response = await DELETE(
      new Request(`${origin}/api/bff/demo/session`, { method: "DELETE", headers: { origin, host: "localhost:3000" } }),
      routeContext,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ redirectTo: "/login" });
    expect(jar.size).toBe(0);
  });
});

describe("POST /api/bff/dev/session", () => {
  it("signs a local developer in as the chosen fixture user", async () => {
    environment({ APP_ENV: "local", DEMO_MODE_ENABLED: "true", ESCALIA_BFF_URL: "http://bff.test" });
    const { POST } = await import("@/app/api/bff/dev/session/route");

    const response = await POST(post("/api/bff/dev/session", { user: "tenant-1" }), routeContext);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ redirectTo: "/dashboard" });
    expect((bffSignIn.mock.calls[0] as unknown as [URL, RequestInit])[1].body).toBe(
      JSON.stringify({ user: "tenant-1" }),
    );
    expect(jar.has("escalia_demo_session")).toBe(true);
  });

  it("is refused outside a developer's own environment", async () => {
    environment({ APP_ENV: "staging", DEMO_MODE_ENABLED: "true", ESCALIA_BFF_URL: "http://bff.test" });
    const { POST } = await import("@/app/api/bff/dev/session/route");

    const response = await POST(post("/api/bff/dev/session", { user: "tenant-1" }), routeContext);

    expect(response.status).toBe(404);
    expect(bffSignIn).not.toHaveBeenCalled();
  });
});
