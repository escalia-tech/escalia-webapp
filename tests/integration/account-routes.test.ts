import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Email and password sign-in through the BFF in Tisseria mode: the routes the sign-in screens call. */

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
const bff = vi.fn();
const answer = (status: number, body: unknown, cookies: string[] = []) =>
  bff.mockImplementationOnce(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: cookies.map((cookie): [string, string] => ["set-cookie", cookie]),
      }),
  );

function environment(values: Record<string, string> = {}) {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("APP_ENV", "local");
  vi.stubEnv("ESCALIA_SIGN_IN", "tisseria");
  vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
  vi.stubEnv("SESSION_SECRET", "s".repeat(40));
  for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
}

beforeEach(() => {
  jar.clear();
  bff.mockReset();
  vi.stubGlobal("fetch", bff);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/bff/account/sign-in", () => {
  it("opens both sessions and goes where the person was going", async () => {
    environment();
    jar.set("ESCALIA_SESSION", "before");
    answer(200, { status: "SIGNED_IN" }, [
      "ESCALIA_SESSION=after; Path=/; HttpOnly",
      "XSRF-TOKEN=tok; Path=/",
      "OTHER=x",
    ]);
    const { POST } = await import("@/app/api/bff/account/sign-in/route");

    const response = await POST(
      post("/api/bff/account/sign-in", { email: " Paul@Example.TEST ", password: "pw", returnTo: "/leases" }),
      routeContext,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ outcome: "signedIn", redirectTo: "/leases" });
    const [, init] = bff.mock.calls[0] as [URL, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ email: "paul@example.test", password: "pw" });
    expect(init.headers).toMatchObject({ cookie: "ESCALIA_SESSION=before" });
    expect(jar.get("ESCALIA_SESSION")).toBe("after");
    expect(jar.has("OTHER")).toBe(false);
    expect(store.set).toHaveBeenCalledWith("XSRF-TOKEN", "tok", expect.objectContaining({ httpOnly: false }));
    expect(jar.has("escalia_account_session")).toBe(true);
  });

  it("keeps only the BFF session while a second step is pending, and never on a refusal", async () => {
    environment();
    answer(200, { status: "CHALLENGE", challenge: "EMAIL_OTP_REQUIRED", destination: "p***" }, [
      "ESCALIA_SESSION=pending; Path=/",
    ]);
    const { POST } = await import("@/app/api/bff/account/sign-in/route");

    const pending = await POST(post("/api/bff/account/sign-in", { email: "a@b.test", password: "pw" }), routeContext);
    expect(await pending.json()).toEqual({
      outcome: "challenge",
      challenge: "EMAIL_OTP_REQUIRED",
      destination: "p***",
      redirectTo: "/dashboard",
    });
    expect([...jar.keys()]).toEqual(["ESCALIA_SESSION"]);

    jar.clear();
    answer(401, { code: "auth.invalid_credentials" });
    const refused = await POST(post("/api/bff/account/sign-in", { email: "a@b.test", password: "no" }), routeContext);
    expect((await refused.json()).outcome).toBe("invalidCredentials");
    expect(jar.size).toBe(0);
  });

  it("is unavailable when account sign-in is off, and refuses a malformed request", async () => {
    environment({ ESCALIA_SIGN_IN: "" });
    const off = await import("@/app/api/bff/account/sign-in/route");
    const response = await off.POST(
      post("/api/bff/account/sign-in", { email: "a@b.test", password: "x" }),
      routeContext,
    );
    expect((await response.json()).error.code).toBe("auth.provider_unavailable");

    environment();
    const on = await import("@/app/api/bff/account/sign-in/route");
    const bad = await on.POST(post("/api/bff/account/sign-in", { email: "nope", password: "" }), routeContext);
    expect(bad.status).toBe(400);
    expect(bff).not.toHaveBeenCalled();
  });
});

describe("POST /api/bff/account/challenge", () => {
  it("sends the code with the pending BFF session and opens the account session", async () => {
    environment();
    jar.set("ESCALIA_SESSION", "pending");
    answer(200, { status: "SIGNED_IN" }, ["ESCALIA_SESSION=done; Path=/"]);
    const { POST } = await import("@/app/api/bff/account/challenge/route");

    const response = await POST(
      post("/api/bff/account/challenge", { email: "a@b.test", code: "123456", returnTo: "//evil.test" }),
      routeContext,
    );

    expect(await response.json()).toEqual({ outcome: "signedIn", redirectTo: "/dashboard" });
    expect(JSON.parse((bff.mock.calls[0] as [URL, RequestInit])[1].body as string)).toEqual({ code: "123456" });
    expect(jar.get("ESCALIA_SESSION")).toBe("done");
    expect(jar.has("escalia_account_session")).toBe(true);
  });

  it("sends a new password, and opens nothing when the step has expired", async () => {
    environment();
    answer(410, { code: "auth.challenge_expired" });
    const { POST } = await import("@/app/api/bff/account/challenge/route");

    const response = await POST(
      post("/api/bff/account/challenge", { email: "a@b.test", newPassword: "N3w" }),
      routeContext,
    );

    expect((await response.json()).outcome).toBe("challengeExpired");
    expect(JSON.parse((bff.mock.calls[0] as [URL, RequestInit])[1].body as string)).toEqual({ newPassword: "N3w" });
    expect(jar.size).toBe(0);
  });

  it("needs exactly one of the code and the new password, and account sign-in on", async () => {
    environment();
    const { POST } = await import("@/app/api/bff/account/challenge/route");
    const both = await POST(
      post("/api/bff/account/challenge", { email: "a@b.test", code: "1", newPassword: "x" }),
      routeContext,
    );
    expect((await both.json()).error.code).toBe("validation.failed");
    const none = await POST(post("/api/bff/account/challenge", { email: "a@b.test" }), routeContext);
    expect(none.status).toBe(400);

    environment({ ESCALIA_BFF_URL: "" });
    const off = await import("@/app/api/bff/account/challenge/route");
    const response = await off.POST(post("/api/bff/account/challenge", { email: "a@b.test", code: "1" }), routeContext);
    expect((await response.json()).error.code).toBe("auth.provider_unavailable");
    expect(bff).not.toHaveBeenCalled();
  });
});

describe("password reset routes", () => {
  it("ask for a code and set the new password", async () => {
    environment();
    answer(202, { status: "SENT" });
    answer(200, { status: "RESET" });
    const forgot = await import("@/app/api/bff/account/password/forgot/route");
    const reset = await import("@/app/api/bff/account/password/reset/route");

    const sent = await forgot.POST(post("/api/bff/account/password/forgot", { email: "A@b.test" }), routeContext);
    expect(await sent.json()).toEqual({ outcome: "sent" });
    const done = await reset.POST(
      post("/api/bff/account/password/reset", { email: "a@b.test", code: "123", password: "N3w" }),
      routeContext,
    );
    expect(await done.json()).toEqual({ outcome: "reset" });
    expect((bff.mock.calls[0] as [URL])[0].pathname).toBe("/auth/password/forgot");
    expect(JSON.parse((bff.mock.calls[1] as [URL, RequestInit])[1].body as string)).toEqual({
      email: "a@b.test",
      code: "123",
      password: "N3w",
    });
  });

  it("are unavailable when account sign-in is off", async () => {
    environment({ ESCALIA_SIGN_IN: "" });
    const forgot = await import("@/app/api/bff/account/password/forgot/route");
    const reset = await import("@/app/api/bff/account/password/reset/route");
    const a = await forgot.POST(post("/api/bff/account/password/forgot", { email: "a@b.test" }), routeContext);
    const b = await reset.POST(
      post("/api/bff/account/password/reset", { email: "a@b.test", code: "1", password: "x" }),
      routeContext,
    );
    expect((await a.json()).error.code).toBe("auth.provider_unavailable");
    expect((await b.json()).error.code).toBe("auth.provider_unavailable");
  });
});

describe("POST /api/bff/account/sign-up", () => {
  it("opens an account with the email and password only", async () => {
    environment();
    answer(201, { status: "CHALLENGE", challenge: "EMAIL_OTP_REQUIRED" }, ["ESCALIA_SESSION=s2; Path=/"]);
    const { POST } = await import("@/app/api/bff/account/sign-up/route");

    const response = await POST(
      post("/api/bff/account/sign-up", { email: " Luc@Example.TEST ", password: "long-enough-1" }),
      routeContext,
    );

    expect(await response.json()).toEqual({
      outcome: "challenge",
      challenge: "EMAIL_OTP_REQUIRED",
      redirectTo: "/dashboard",
    });
    expect(bff).toHaveBeenCalledTimes(1);
    const [url, init] = bff.mock.calls[0] as [URL, RequestInit];
    expect(url.pathname).toBe("/auth/sign-up");
    expect(JSON.parse(init.body as string)).toEqual({ email: "luc@example.test", password: "long-enough-1" });
    // The BFF session holds the pending code step; no account session before the code is entered.
    expect(jar.get("ESCALIA_SESSION")).toBe("s2");
    expect(jar.has("escalia_account_session")).toBe(false);
  });

  it("keeps where the person came from, an invitation, and sends the typed name to the BFF", async () => {
    environment();
    answer(201, { status: "CHALLENGE", challenge: "EMAIL_OTP_REQUIRED" }, ["ESCALIA_SESSION=s2; Path=/"]);
    const { POST } = await import("@/app/api/bff/account/sign-up/route");

    const back = await POST(
      post("/api/bff/account/sign-up", {
        email: "luc@example.test",
        password: "long-enough-1",
        name: " Luc Tremblay ",
        returnTo: "/invitation/abc",
      }),
      routeContext,
    );
    expect((await back.json()).redirectTo).toBe("/invitation/abc");
    // The typed name goes to the BFF (so others see the person by name); the return target stays here.
    const [, init] = bff.mock.calls[0] as [URL, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      email: "luc@example.test",
      password: "long-enough-1",
      name: "Luc Tremblay",
    });

    answer(201, { status: "CHALLENGE", challenge: "EMAIL_OTP_REQUIRED" }, ["ESCALIA_SESSION=s2; Path=/"]);
    const elsewhere = await POST(
      post("/api/bff/account/sign-up", {
        email: "luc@example.test",
        password: "long-enough-1",
        returnTo: "//evil.test",
      }),
      routeContext,
    );
    expect((await elsewhere.json()).redirectTo).toBe("/dashboard");
  });

  it("opens the account session when Tisseria signs the new account in at once", async () => {
    environment();
    answer(201, { status: "SIGNED_IN" }, ["ESCALIA_SESSION=s3; Path=/"]);
    const { POST } = await import("@/app/api/bff/account/sign-up/route");

    const response = await POST(
      post("/api/bff/account/sign-up", { email: "luc@example.test", password: "long-enough-1" }),
      routeContext,
    );

    expect(await response.json()).toEqual({ outcome: "signedIn", redirectTo: "/dashboard" });
    expect(jar.has("escalia_account_session")).toBe(true);
  });

  it("is unavailable when account sign-in is off, and refuses a short password", async () => {
    environment({ ESCALIA_SIGN_IN: "" });
    const off = await import("@/app/api/bff/account/sign-up/route");
    const response = await off.POST(
      post("/api/bff/account/sign-up", { email: "a@b.test", password: "long-enough-1" }),
      routeContext,
    );
    expect((await response.json()).error.code).toBe("auth.provider_unavailable");

    environment();
    const on = await import("@/app/api/bff/account/sign-up/route");
    const short = await on.POST(
      post("/api/bff/account/sign-up", { email: "a@b.test", password: "short" }),
      routeContext,
    );
    expect(short.status).toBe(400);
    expect(bff).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/bff/account/session", () => {
  const leave = () =>
    new Request(`${origin}/api/bff/account/session`, { method: "DELETE", headers: { origin, host: "localhost:3000" } });
  const signedIn = { kind: "account", id: "account", user: { displayName: "a", initials: "A", email: "a@b.test" } };

  it("signs out at the BFF, then clears every session cookie", async () => {
    environment();
    getSession.mockResolvedValue(signedIn);
    for (const name of ["escalia_account_session", "ESCALIA_SESSION", "XSRF-TOKEN", "escalia_locale_session"]) {
      jar.set(name, "x");
    }
    bff.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const { DELETE } = await import("@/app/api/bff/account/session/route");

    const response = await DELETE(leave(), routeContext);

    expect(await response.json()).toEqual({ redirectTo: "/login" });
    expect((bff.mock.calls[0] as [URL])[0].pathname).toBe("/logout");
    expect(jar.size).toBe(0);
  });

  it("clears the cookies even without a BFF", async () => {
    environment({ ESCALIA_BFF_URL: "", ESCALIA_SIGN_IN: "" });
    getSession.mockResolvedValue(signedIn);
    jar.set("escalia_account_session", "x");
    const { DELETE } = await import("@/app/api/bff/account/session/route");

    const response = await DELETE(leave(), routeContext);

    expect(response.status).toBe(200);
    expect(bff).not.toHaveBeenCalled();
    expect(jar.size).toBe(0);
  });
});

describe("the authenticator app routes", () => {
  const signedIn = { kind: "account", id: "account", user: { displayName: "a", initials: "A", email: "a@b.test" } };
  const get = () =>
    new Request(`${origin}/api/bff/account/authenticator-app`, { headers: { origin, host: "localhost:3000" } });
  const setup = {
    secretCode: "JBSWY3DPEHPK3PXP",
    otpauthUri: "otpauth://totp/Escalia%3Aa%40b.test?secret=JBSWY3DPEHPK3PXP&issuer=Escalia",
    qrCode: "data:image/svg+xml;base64,PHN2Zy8+",
  };

  it("reads the status, starts the setup and confirms the first code, with the browser's BFF cookies", async () => {
    environment();
    getSession.mockResolvedValue(signedIn);
    jar.set("ESCALIA_SESSION", "s1");
    jar.set("XSRF-TOKEN", "tok");
    answer(200, { inUse: false, recommended: true });
    answer(200, setup);
    bff.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const status = await import("@/app/api/bff/account/authenticator-app/route");
    const start = await import("@/app/api/bff/account/authenticator-app/setup/route");
    const confirm = await import("@/app/api/bff/account/authenticator-app/confirm/route");

    expect(await (await status.GET(get(), routeContext)).json()).toEqual({ inUse: false, recommended: true });
    expect(await (await start.POST(post("/api/bff/account/authenticator-app/setup", {}), routeContext)).json()).toEqual(
      setup,
    );
    const done = await confirm.POST(
      post("/api/bff/account/authenticator-app/confirm", { code: " 123456 " }),
      routeContext,
    );
    expect(await done.json()).toEqual({ outcome: "added" });
    const [, init] = bff.mock.calls[2] as [URL, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ code: "123456" });
    expect(init.headers).toMatchObject({ cookie: "ESCALIA_SESSION=s1; XSRF-TOKEN=tok", "x-xsrf-token": "tok" });
  });

  it("refuses a code that is not six digits, and is unavailable when account sign-in is off", async () => {
    environment();
    getSession.mockResolvedValue(signedIn);
    const confirm = await import("@/app/api/bff/account/authenticator-app/confirm/route");
    const bad = await confirm.POST(post("/api/bff/account/authenticator-app/confirm", { code: "12a" }), routeContext);
    expect(bad.status).toBe(400);
    expect(bff).not.toHaveBeenCalled();

    environment({ ESCALIA_SIGN_IN: "" });
    getSession.mockResolvedValue(signedIn);
    const status = await import("@/app/api/bff/account/authenticator-app/route");
    const start = await import("@/app/api/bff/account/authenticator-app/setup/route");
    const off = await import("@/app/api/bff/account/authenticator-app/confirm/route");
    for (const response of [
      await status.GET(get(), routeContext),
      await start.POST(post("/api/bff/account/authenticator-app/setup", {}), routeContext),
      await off.POST(post("/api/bff/account/authenticator-app/confirm", { code: "123456" }), routeContext),
    ]) {
      expect((await response.json()).error.code).toBe("auth.provider_unavailable");
    }
    expect(bff).not.toHaveBeenCalled();
  });
});
