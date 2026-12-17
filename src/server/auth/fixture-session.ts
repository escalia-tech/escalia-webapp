import { COOKIE_NAMES } from "@/lib/cookies";
import { ApplicationError } from "@/lib/observability/errors/application-error";
import { DEMO_SESSION_TTL_SECONDS, issueDemoSessionToken } from "@/server/session/demo-session";

import { type DevUser, signInDevUser } from "./dev-sign-in-core";

/** The cookies the Java BFF sets at sign-in: its session and the double-submit CSRF token. */
export const BFF_COOKIES = ["ESCALIA_SESSION", "XSRF-TOKEN"] as const;

/** The part of Next's cookie store this needs; injected so it is tested without a request. */
export interface CookieJar {
  set(
    name: string,
    value: string,
    options: { httpOnly: boolean; sameSite: "lax"; secure: boolean; path: string; maxAge?: number },
  ): void;
  delete(name: string): void;
}

export interface FixtureEnv {
  bffBaseUrl: string | undefined;
  upstreamTimeoutMs: number;
  secureCookies: boolean;
}

export interface FixtureSignInOptions {
  /** Create a blank organization for local developer sign-in. Demo entry must use the organization already seeded. */
  ensureOrganization?: boolean;
  /** Refuse the demo entry unless the authenticated organization has at least one real building. */
  requireExistingBuilding?: boolean;
}

/**
 * Signs a fixture user in at the BFF dev mode and opens the webapp's own session beside it. Used by the local
 * sign-in (any fixture user) and by the demo entry (the owner of the seeded demo organization).
 */
export async function enterAsFixtureUser(
  jar: CookieJar,
  user: DevUser,
  env: FixtureEnv,
  fetcher?: typeof fetch,
  options: FixtureSignInOptions = {},
): Promise<void> {
  if (!env.bffBaseUrl) {
    throw new ApplicationError("demo.disabled", "Signing in needs the BFF");
  }
  const bffCookies = await signInDevUser({
    baseUrl: env.bffBaseUrl,
    user,
    signal: AbortSignal.timeout(env.upstreamTimeoutMs),
    fetcher,
    ensureOrganization: options.ensureOrganization,
    requireExistingBuilding: options.requireExistingBuilding,
  });
  for (const { name, value } of bffCookies) {
    // The CSRF token is read by the browser code (double submit); the session never is.
    jar.set(name, value, { httpOnly: name !== "XSRF-TOKEN", sameSite: "lax", secure: env.secureCookies, path: "/" });
  }
  jar.set(COOKIE_NAMES.demoSession, issueDemoSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: env.secureCookies,
    path: "/",
    maxAge: DEMO_SESSION_TTL_SECONDS,
  });
}

/** Leaves both sessions: the webapp's, its temporary language override and the BFF's cookies. */
export function leaveFixtureSession(jar: CookieJar): void {
  for (const name of [COOKIE_NAMES.demoSession, COOKIE_NAMES.localeSession, ...BFF_COOKIES]) {
    jar.delete(name);
  }
}
