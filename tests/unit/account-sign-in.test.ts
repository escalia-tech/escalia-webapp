import { describe, expect, it, vi } from "vitest";

import {
  answerChallenge,
  requestReset,
  resetPassword,
  signIn,
  signOut,
  signUp,
} from "@/server/auth/account-sign-in-core";

const call = (fetcher: typeof fetch, cookies = [{ name: "ESCALIA_SESSION", value: "s1" }]) => ({
  baseUrl: "http://bff.test",
  signal: new AbortController().signal,
  cookies,
  fetcher,
});
const json = (status: number, body: unknown, setCookie?: string) =>
  new Response(JSON.stringify(body), {
    status,
    headers: setCookie ? [["set-cookie", setCookie]] : [],
  });

describe("signIn", () => {
  it("relays the credentials with the browser's BFF cookies and hands back the new session", async () => {
    const fetcher = vi.fn().mockResolvedValue(json(200, { status: "SIGNED_IN" }, "ESCALIA_SESSION=s2; Path=/"));

    const { result, cookies } = await signIn(call(fetcher), "paul@example.test", "secret");

    expect(result).toEqual({ outcome: "signedIn" });
    expect(cookies).toEqual([{ name: "ESCALIA_SESSION", value: "s2" }]);
    const [url, init] = fetcher.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("http://bff.test/auth/sign-in");
    expect(init.headers).toMatchObject({ cookie: "ESCALIA_SESSION=s1" });
    expect(JSON.parse(init.body as string)).toEqual({ email: "paul@example.test", password: "secret" });
  });

  it("passes on Escalia's recommendation of the authenticator app, and nothing else", async () => {
    const recommended = vi
      .fn()
      .mockResolvedValue(json(200, { status: "SIGNED_IN", recommendAuthenticatorApp: "true" }));
    expect((await signIn(call(recommended), "a@b.test", "x")).result).toEqual({
      outcome: "signedIn",
      recommendAuthenticatorApp: true,
    });
    const other = vi.fn().mockResolvedValue(json(200, { status: "SIGNED_IN", recommendAuthenticatorApp: "yes" }));
    expect((await signIn(call(other), "a@b.test", "x")).result).toEqual({ outcome: "signedIn" });
  });

  it("returns a second step with what the screen needs, and only known steps", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        json(200, { status: "CHALLENGE", challenge: "MFA_SETUP_REQUIRED", secretCode: "ABC", destination: "p***" }),
      );
    expect((await signIn(call(fetcher, []), "a@b.test", "x")).result).toEqual({
      outcome: "challenge",
      challenge: "MFA_SETUP_REQUIRED",
      secretCode: "ABC",
      destination: "p***",
    });
    const bare = vi.fn().mockResolvedValue(json(200, { status: "CHALLENGE", challenge: "TOTP_MFA_REQUIRED" }));
    expect((await signIn(call(bare), "a@b.test", "x")).result).toEqual({
      outcome: "challenge",
      challenge: "TOTP_MFA_REQUIRED",
    });
    const unknown = vi.fn().mockResolvedValue(json(200, { status: "CHALLENGE", challenge: "SOMETHING_ELSE" }));
    await expect(signIn(call(unknown), "a@b.test", "x")).rejects.toMatchObject({ code: "auth.provider_unavailable" });
  });

  it("turns the BFF's refusals into outcomes, and anything else into an unavailable provider", async () => {
    for (const [code, outcome] of [
      ["auth.invalid_credentials", "invalidCredentials"],
      ["auth.challenge_expired", "challengeExpired"],
      ["auth.too_many_attempts", "tooManyAttempts"],
      ["auth.sign_in_refused", "refused"],
    ] as const) {
      const fetcher = vi.fn().mockResolvedValue(json(401, { code }));
      expect((await signIn(call(fetcher), "a@b.test", "x")).result).toEqual({ outcome });
    }
    const down = vi.fn().mockResolvedValue(new Response("not json", { status: 502 }));
    await expect(signIn(call(down), "a@b.test", "x")).rejects.toMatchObject({ code: "auth.provider_unavailable" });
    const strange = vi.fn().mockResolvedValue(json(200, ["SIGNED_IN"]));
    await expect(signIn(call(strange), "a@b.test", "x")).rejects.toMatchObject({ code: "auth.provider_unavailable" });
    const numbers = vi.fn().mockResolvedValue(json(200, { status: 1 }));
    await expect(signIn(call(numbers), "a@b.test", "x")).rejects.toMatchObject({ code: "auth.provider_unavailable" });
  });
});

describe("answerChallenge", () => {
  it("sends the code or the new password to the second step", async () => {
    const fetcher = vi.fn().mockImplementation(async () => json(200, { status: "SIGNED_IN" }));
    await answerChallenge(call(fetcher), { code: "123456" });
    await answerChallenge(call(fetcher), { newPassword: "N3w" });
    const bodies = fetcher.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string));
    expect(bodies).toEqual([{ code: "123456" }, { newPassword: "N3w" }]);
    expect((fetcher.mock.calls[0] as [URL])[0].pathname).toBe("/auth/sign-in/challenge");
  });
});

describe("requestReset", () => {
  it("says sent, too many attempts, or throws when the BFF is down", async () => {
    expect(await requestReset(call(vi.fn().mockResolvedValue(json(202, { status: "SENT" }))), "a@b.test")).toBe("sent");
    expect(await requestReset(call(vi.fn().mockResolvedValue(json(429, {}))), "a@b.test")).toBe("tooManyAttempts");
    await expect(requestReset(call(vi.fn().mockResolvedValue(json(502, {}))), "a@b.test")).rejects.toMatchObject({
      code: "auth.provider_unavailable",
    });
  });
});

describe("resetPassword", () => {
  const values = { email: "a@b.test", code: "1", password: "N3w" };
  it("maps each answer of the BFF", async () => {
    const answer = (status: number, body: unknown) =>
      resetPassword(call(vi.fn().mockResolvedValue(json(status, body))), values);
    expect(await answer(200, { status: "RESET" })).toEqual({ outcome: "reset" });
    expect(await answer(429, {})).toEqual({ outcome: "tooManyAttempts" });
    expect(await answer(400, { code: "auth.reset_code_invalid" })).toEqual({ outcome: "codeInvalid" });
    expect(await answer(410, { code: "auth.reset_code_expired" })).toEqual({ outcome: "codeExpired" });
    await expect(answer(502, {})).rejects.toMatchObject({ code: "auth.provider_unavailable" });
  });
});

describe("signUp", () => {
  const values = { email: "a@b.test", password: "long-enough-1" };
  const answer = async (status: number, body: unknown) =>
    (await signUp(call(vi.fn().mockResolvedValue(json(status, body)), []), values)).result;

  it("hands back the email code step with the BFF session that holds it: one code, no second sign-in", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        json(201, { status: "CHALLENGE", challenge: "EMAIL_OTP_REQUIRED" }, "ESCALIA_SESSION=s2; Path=/"),
      );

    const { result, cookies } = await signUp(call(fetcher, []), values);

    expect(result).toEqual({ outcome: "challenge", challenge: "EMAIL_OTP_REQUIRED" });
    expect(cookies).toEqual([{ name: "ESCALIA_SESSION", value: "s2" }]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect((fetcher.mock.calls[0] as [URL])[0].pathname).toBe("/auth/sign-up");
  });

  it("says signed in, rejected, too many attempts, or throws", async () => {
    expect(await answer(201, { status: "SIGNED_IN" })).toEqual({ outcome: "signedIn" });
    expect(await answer(422, { code: "auth.sign_up_rejected" })).toEqual({ outcome: "rejected" });
    expect(await answer(429, {})).toEqual({ outcome: "tooManyAttempts" });
    await expect(answer(404, {})).rejects.toMatchObject({ code: "auth.provider_unavailable" });
    await expect(answer(201, { status: "CREATED" })).rejects.toMatchObject({ code: "auth.provider_unavailable" });
  });
});

describe("signOut", () => {
  it("posts to the BFF logout with the session and the CSRF token, and never throws", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    await signOut(
      call(fetcher, [
        { name: "ESCALIA_SESSION", value: "s1" },
        { name: "XSRF-TOKEN", value: "x1" },
      ]),
    );
    const [url, init] = fetcher.mock.calls[0] as [URL, RequestInit];
    expect(url.pathname).toBe("/logout");
    expect(init.headers).toEqual({ cookie: "ESCALIA_SESSION=s1; XSRF-TOKEN=x1", "x-xsrf-token": "x1" });

    const failing = vi.fn().mockRejectedValue(new Error("down"));
    await expect(signOut({ ...call(failing), cookies: undefined })).resolves.toBeUndefined();
    expect((failing.mock.calls[0] as [URL, RequestInit])[1].headers).toEqual({ cookie: "" });
  });
});
