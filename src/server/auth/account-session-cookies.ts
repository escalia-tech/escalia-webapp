import { COOKIE_NAMES } from "@/lib/cookies";
import { ACCOUNT_SESSION_TTL_SECONDS, issueAccountSessionToken } from "@/server/session/account-session";

import type { BffCookie } from "./dev-sign-in-core";
import { BFF_COOKIES, type CookieJar } from "./fixture-session";

/** The BFF cookies the browser holds, to send back to the BFF on the next step. */
export function bffCookiesFrom(store: { get(name: string): { value: string } | undefined }): BffCookie[] {
  return BFF_COOKIES.flatMap((name) => {
    const value = store.get(name)?.value;
    return value ? [{ name, value }] : [];
  });
}

/** Passes the BFF's cookies on to the browser: its session stays HttpOnly, the CSRF token is read by the page. */
export function keepBffCookies(jar: CookieJar, cookies: readonly BffCookie[], secure: boolean): void {
  for (const { name, value } of cookies) {
    if ((BFF_COOKIES as readonly string[]).includes(name)) {
      jar.set(name, value, {
        httpOnly: name !== "XSRF-TOKEN",
        sameSite: "lax",
        secure,
        path: "/",
      });
    }
  }
}

/** Opens the webapp's account session beside the BFF session. */
export function openAccountSession(jar: CookieJar, email: string, secure: boolean): void {
  jar.set(COOKIE_NAMES.accountSession, issueAccountSessionToken(email), {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: ACCOUNT_SESSION_TTL_SECONDS,
  });
}

/** Leaves both sessions and the temporary language override. */
export function leaveAccountSession(jar: CookieJar): void {
  for (const name of [COOKIE_NAMES.accountSession, COOKIE_NAMES.localeSession, ...BFF_COOKIES]) {
    jar.delete(name);
  }
}
