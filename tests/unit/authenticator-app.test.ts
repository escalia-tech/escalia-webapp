import { describe, expect, it, vi } from "vitest";

import {
  confirmAuthenticatorApp,
  readAuthenticatorApp,
  startAuthenticatorApp,
} from "@/server/auth/authenticator-app-core";

const cookies = [
  { name: "ESCALIA_SESSION", value: "s1" },
  { name: "XSRF-TOKEN", value: "tok" },
];
const call = (fetcher: typeof fetch, held = cookies) => ({
  baseUrl: "http://bff.test",
  signal: new AbortController().signal,
  cookies: held,
  fetcher,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const setup = {
  secretCode: "JBSWY3DPEHPK3PXP",
  otpauthUri: "otpauth://totp/Escalia%3Apaul%40example.test?secret=JBSWY3DPEHPK3PXP&issuer=Escalia",
  qrCode: "data:image/svg+xml;base64,PHN2Zy8+",
};

describe("readAuthenticatorApp", () => {
  it("asks the BFF with the browser's session and answers what it knows", async () => {
    const fetcher = vi.fn().mockResolvedValue(json(200, { inUse: false, recommended: true }));

    expect(await readAuthenticatorApp(call(fetcher))).toEqual({ inUse: false, recommended: true });
    const [url, init] = fetcher.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("http://bff.test/auth/authenticator-app");
    expect(init.method).toBe("GET");
    expect(init.headers).toEqual({ accept: "application/json", cookie: "ESCALIA_SESSION=s1; XSRF-TOKEN=tok" });
    expect(init.body).toBeUndefined();
  });

  it("asks to sign in on 401, and is unavailable on any other failure or shape", async () => {
    await expect(readAuthenticatorApp(call(vi.fn().mockResolvedValue(json(401, {}))))).rejects.toMatchObject({
      code: "auth.unauthenticated",
    });
    for (const answer of [json(502, {}), json(200, { inUse: "no" }), new Response("not json", { status: 200 })]) {
      await expect(readAuthenticatorApp(call(vi.fn().mockResolvedValue(answer)))).rejects.toMatchObject({
        code: "auth.provider_unavailable",
      });
    }
  });
});

describe("startAuthenticatorApp", () => {
  it("posts with the CSRF token and answers the key, the link and the QR code", async () => {
    const fetcher = vi.fn().mockResolvedValue(json(200, setup));

    expect(await startAuthenticatorApp(call(fetcher))).toEqual(setup);
    const [url, init] = fetcher.mock.calls[0] as [URL, RequestInit];
    expect(url.pathname).toBe("/auth/authenticator-app/setup");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "x-xsrf-token": "tok" });
    expect(init.headers).not.toHaveProperty("content-type");
  });

  it("refuses a QR code that is not an SVG data URI, or a key or link of another kind", async () => {
    for (const wrong of [
      { ...setup, qrCode: "<svg onload=alert(1)>" },
      { ...setup, secretCode: "not base32!" },
      { ...setup, otpauthUri: "https://example.test" },
    ]) {
      await expect(startAuthenticatorApp(call(vi.fn().mockResolvedValue(json(200, wrong))))).rejects.toMatchObject({
        code: "auth.provider_unavailable",
      });
    }
  });

  it("sends no CSRF header when the browser holds none, and uses the global fetch by default", async () => {
    const fetcher = vi.fn().mockResolvedValue(json(200, setup));
    await startAuthenticatorApp(call(fetcher, []));
    expect((fetcher.mock.calls[0] as [URL, RequestInit])[1].headers).toEqual({
      accept: "application/json",
      cookie: "",
    });

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, setup)));
    await startAuthenticatorApp({ baseUrl: "http://bff.test", signal: new AbortController().signal });
    expect(fetch).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});

describe("confirmAuthenticatorApp", () => {
  it("sends the code and says whether the app is on", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(json(400, { code: "auth.authenticator_code_invalid" }));

    expect(await confirmAuthenticatorApp(call(fetcher), "123456")).toBe("added");
    const [url, init] = fetcher.mock.calls[0] as [URL, RequestInit];
    expect(url.pathname).toBe("/auth/authenticator-app/confirm");
    expect(JSON.parse(init.body as string)).toEqual({ code: "123456" });
    expect(init.headers).toMatchObject({ "content-type": "application/json", "x-xsrf-token": "tok" });
    expect(await confirmAuthenticatorApp(call(fetcher), "000000")).toBe("codeInvalid");
  });

  it("asks to sign in on 401, and is unavailable otherwise", async () => {
    await expect(
      confirmAuthenticatorApp(call(vi.fn().mockResolvedValue(json(401, {}))), "123456"),
    ).rejects.toMatchObject({ code: "auth.unauthenticated" });
    await expect(
      confirmAuthenticatorApp(call(vi.fn().mockResolvedValue(json(502, {}))), "123456"),
    ).rejects.toMatchObject({ code: "auth.provider_unavailable" });
  });
});
