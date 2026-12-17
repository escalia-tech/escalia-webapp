import { beforeEach, describe, expect, it, vi } from "vitest";

import { COOKIE_NAMES } from "@/lib/cookies";
import { type CookieJar, enterAsFixtureUser, leaveFixtureSession } from "@/server/auth/fixture-session";

const env = { bffBaseUrl: "http://bff.test", upstreamTimeoutMs: 1000, secureCookies: true };

function jar() {
  const set = vi.fn<CookieJar["set"]>();
  const del = vi.fn<CookieJar["delete"]>();
  return { set, delete: del } satisfies CookieJar;
}

describe("enterAsFixtureUser", () => {
  beforeEach(() => {
    vi.stubEnv("DEMO_SESSION_SECRET", "x".repeat(40));
  });

  it("keeps the BFF cookies, the CSRF token readable by the page, and opens the webapp session", async () => {
    const cookies = jar();
    const fetcher = vi.fn().mockResolvedValueOnce(
      new Response(null, {
        status: 204,
        headers: [
          ["set-cookie", "ESCALIA_SESSION=abc; Path=/; HttpOnly"],
          ["set-cookie", "XSRF-TOKEN=tok; Path=/"],
        ],
      }),
    );

    await enterAsFixtureUser(cookies, "tenant-1", env, fetcher);

    expect(cookies.set).toHaveBeenCalledWith("ESCALIA_SESSION", "abc", {
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
    });
    expect(cookies.set).toHaveBeenCalledWith("XSRF-TOKEN", "tok", expect.objectContaining({ httpOnly: false }));
    expect(cookies.set).toHaveBeenCalledWith(
      COOKIE_NAMES.demoSession,
      expect.stringMatching(/^v1\./),
      expect.objectContaining({ httpOnly: true, secure: true, maxAge: expect.any(Number) }),
    );
  });

  it("refuses without a BFF to sign in to, and opens no session", async () => {
    const cookies = jar();

    await expect(enterAsFixtureUser(cookies, "landlord-1", { ...env, bffBaseUrl: undefined })).rejects.toMatchObject({
      code: "demo.disabled",
    });
    expect(cookies.set).not.toHaveBeenCalled();
  });

  it("opens no webapp session when the BFF refuses the sign-in", async () => {
    const cookies = jar();
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 }));

    await expect(enterAsFixtureUser(cookies, "landlord-1", env, fetcher)).rejects.toThrow("401");
    expect(cookies.set).not.toHaveBeenCalled();
  });

  it("does not create an empty organization when entering the seeded demo", async () => {
    const cookies = jar();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 204,
          headers: [
            ["set-cookie", "ESCALIA_SESSION=abc; Path=/; HttpOnly"],
            ["set-cookie", "XSRF-TOKEN=tok; Path=/"],
          ],
        }),
      )
      .mockResolvedValueOnce(Response.json({ items: [{ id: "building-1" }] }));

    await enterAsFixtureUser(cookies, "landlord-1", env, fetcher, {
      ensureOrganization: false,
      requireExistingBuilding: true,
    });

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0]?.[0]).toEqual(new URL("/auth/dev/login", env.bffBaseUrl));
    expect(fetcher.mock.calls[1]?.[0]).toEqual(new URL("/pages/buildings?page=1&pageSize=1", env.bffBaseUrl));
  });

  it("opens no demo session when the seeded organization has no buildings", async () => {
    const cookies = jar();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 204,
          headers: [
            ["set-cookie", "ESCALIA_SESSION=abc; Path=/; HttpOnly"],
            ["set-cookie", "XSRF-TOKEN=tok; Path=/"],
          ],
        }),
      )
      .mockResolvedValueOnce(Response.json({ items: [] }));

    await expect(
      enterAsFixtureUser(cookies, "landlord-1", env, fetcher, {
        ensureOrganization: false,
        requireExistingBuilding: true,
      }),
    ).rejects.toMatchObject({ code: "organization.missing" });
    expect(cookies.set).not.toHaveBeenCalled();
  });
});

describe("leaveFixtureSession", () => {
  it("clears the webapp session, the language override and both BFF cookies", () => {
    const cookies = jar();

    leaveFixtureSession(cookies);

    expect(cookies.delete.mock.calls.map(([name]) => name)).toEqual([
      COOKIE_NAMES.demoSession,
      COOKIE_NAMES.localeSession,
      "ESCALIA_SESSION",
      "XSRF-TOKEN",
    ]);
  });
});
