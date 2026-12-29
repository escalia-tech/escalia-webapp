import { ApplicationError } from "@/lib/observability/errors/application-error";

import { type BffCookie, parseSetCookies } from "./dev-sign-in-core";

/**
 * Sign-in with an email and password on Escalia's own screens (ADR on sign-in and permissions on Tisseria). The BFF
 * signs the person in at Tisseria and keeps the tokens in its own session; this module only relays the form to the
 * BFF and hands back its cookies and a plain outcome the screen can show. Pure (the fetcher is injected) so it is
 * tested without a server. Passwords and codes are never logged.
 */

/** A second step Tisseria can ask for. */
export const CHALLENGES = [
  "EMAIL_OTP_REQUIRED",
  "SMS_OTP_REQUIRED",
  "SMS_MFA_REQUIRED",
  "TOTP_MFA_REQUIRED",
  "MFA_SETUP_REQUIRED",
  "MFA_SELECTION_REQUIRED",
  "PASSWORD_CHANGE_REQUIRED",
] as const;
export type Challenge = (typeof CHALLENGES)[number];

export type SignInOutcome =
  | { outcome: "signedIn"; recommendAuthenticatorApp?: true }
  | {
      outcome: "challenge";
      challenge: Challenge;
      destination?: string;
      secretCode?: string;
    }
  | { outcome: "invalidCredentials" }
  | { outcome: "challengeExpired" }
  | { outcome: "tooManyAttempts" }
  | { outcome: "refused" };

export type ResetOutcome =
  | { outcome: "reset" }
  | { outcome: "codeInvalid" }
  | { outcome: "codeExpired" }
  | { outcome: "tooManyAttempts" };

export interface BffCall {
  baseUrl: string;
  signal: AbortSignal;
  /** The BFF cookies the browser already holds (the pending second step lives in the BFF session). */
  cookies?: readonly BffCookie[];
  fetcher?: typeof fetch;
}

export interface Relayed<T> {
  result: T;
  /** Cookies the BFF set (its session after sign-in, a new id after a second step). */
  cookies: BffCookie[];
}

const BFF_CODES: Record<string, SignInOutcome["outcome"]> = {
  "auth.invalid_credentials": "invalidCredentials",
  "auth.challenge_expired": "challengeExpired",
  "auth.too_many_attempts": "tooManyAttempts",
  "auth.sign_in_refused": "refused",
};

async function post(call: BffCall, path: string, body: unknown): Promise<{ response: Response; json: unknown }> {
  const fetcher = call.fetcher ?? fetch;
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (call.cookies && call.cookies.length > 0) {
    headers.cookie = call.cookies.map(({ name, value }) => `${name}=${value}`).join("; ");
  }
  const response = await fetcher(new URL(path, call.baseUrl), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
    signal: call.signal,
  });
  const json: unknown = await response.json().catch(() => null);
  return { response, json };
}

function field(json: unknown, name: string): string | undefined {
  if (typeof json !== "object" || json === null || !(name in json)) return undefined;
  const value = (json as Record<string, unknown>)[name];
  return typeof value === "string" ? value : undefined;
}

function unavailable(status: number): ApplicationError {
  return new ApplicationError("auth.provider_unavailable", `The BFF sign-in answered ${status}`, { retryable: false });
}

function signInOutcome(response: Response, json: unknown): SignInOutcome {
  if (response.ok && field(json, "status") === "SIGNED_IN") {
    // Escalia recommends the authenticator app to a person who signs in with the email code; never required.
    return field(json, "recommendAuthenticatorApp") === "true"
      ? { outcome: "signedIn", recommendAuthenticatorApp: true }
      : { outcome: "signedIn" };
  }
  const challenge = field(json, "challenge");
  if (response.ok && field(json, "status") === "CHALLENGE" && CHALLENGES.includes(challenge as Challenge)) {
    const destination = field(json, "destination");
    const secretCode = field(json, "secretCode");
    return {
      outcome: "challenge",
      challenge: challenge as Challenge,
      ...(destination ? { destination } : {}),
      ...(secretCode ? { secretCode } : {}),
    };
  }
  const known = BFF_CODES[field(json, "code") ?? ""];
  if (!response.ok && known) return { outcome: known } as SignInOutcome;
  throw unavailable(response.status);
}

/** Step one: the email and password. */
export async function signIn(call: BffCall, email: string, password: string): Promise<Relayed<SignInOutcome>> {
  const { response, json } = await post(call, "/auth/sign-in", {
    email,
    password,
  });
  return {
    result: signInOutcome(response, json),
    cookies: parseSetCookies(response.headers.getSetCookie()),
  };
}

/** Step two: the code Tisseria sent, or the new password it asked for. */
export async function answerChallenge(
  call: BffCall,
  answer: { code: string } | { newPassword: string },
): Promise<Relayed<SignInOutcome>> {
  const { response, json } = await post(call, "/auth/sign-in/challenge", answer);
  return {
    result: signInOutcome(response, json),
    cookies: parseSetCookies(response.headers.getSetCookie()),
  };
}

/** Asks for a reset code; the answer is the same whether the account exists or not. */
export async function requestReset(call: BffCall, email: string): Promise<"sent" | "tooManyAttempts"> {
  const { response } = await post(call, "/auth/password/forgot", { email });
  if (response.status === 429) return "tooManyAttempts";
  if (response.ok) return "sent";
  throw unavailable(response.status);
}

export type SignUpOutcome = SignInOutcome | { outcome: "rejected" };

/**
 * Opens an account (no organization, no role). Tisseria then signs the person in and sends the email code: the
 * outcome is that step (asked on the same screen, so only one code is sent) or, rarely, signed in at once. The answer
 * is the same whether the email already had an account.
 */
export async function signUp(
  call: BffCall,
  values: { email: string; password: string; name?: string },
): Promise<Relayed<SignUpOutcome>> {
  const { response, json } = await post(call, "/auth/sign-up", values);
  const cookies = parseSetCookies(response.headers.getSetCookie());
  if (response.status === 429) return { result: { outcome: "tooManyAttempts" }, cookies };
  if (field(json, "code") === "auth.sign_up_rejected") return { result: { outcome: "rejected" }, cookies };
  if (response.status !== 201) throw unavailable(response.status);
  return { result: signInOutcome(response, json), cookies };
}

/** Sets a new password with the emailed code. */
export async function resetPassword(
  call: BffCall,
  values: { email: string; code: string; password: string },
): Promise<ResetOutcome> {
  const { response, json } = await post(call, "/auth/password/reset", values);
  if (response.ok) return { outcome: "reset" };
  if (response.status === 429) return { outcome: "tooManyAttempts" };
  const code = field(json, "code");
  if (code === "auth.reset_code_invalid") return { outcome: "codeInvalid" };
  if (code === "auth.reset_code_expired") return { outcome: "codeExpired" };
  throw unavailable(response.status);
}

/** Ends the BFF session (which also ends the Tisseria session). Best effort: the caller clears the cookies anyway. */
export async function signOut(call: BffCall): Promise<void> {
  const fetcher = call.fetcher ?? fetch;
  const cookies = call.cookies ?? [];
  const xsrf = cookies.find((cookie) => cookie.name === "XSRF-TOKEN")?.value;
  await fetcher(new URL("/logout", call.baseUrl), {
    method: "POST",
    headers: {
      cookie: cookies.map(({ name, value }) => `${name}=${value}`).join("; "),
      ...(xsrf ? { "x-xsrf-token": xsrf } : {}),
    },
    cache: "no-store",
    signal: call.signal,
  }).catch(() => undefined);
}
