import "server-only";

import { cookies } from "next/headers";

import { COOKIE_NAMES } from "@/lib/cookies";
import { ApplicationError } from "@/lib/observability/errors/application-error";

import { getServerEnv, isDemoModeEnabled } from "../config/env";
import { verifyAccountSessionToken } from "../session/account-session";
import { verifyDemoSessionToken } from "../session/demo-session";
import { demoEntryAvailable, devSignInAvailable } from "./dev-sign-in-core";

/**
 * Authentication seam. Two webapp sessions can exist, each beside a BFF session: the account session of a person who
 * signed in with their email and password (BFF in Tisseria mode, ESCALIA_SIGN_IN=tisseria), and the demo session
 * opened beside a BFF dev-mode sign-in (the demo entry or the local sign-in as a fixture user). Everything else fails
 * closed. What the person may see and do is decided by the BFF and the core on every call, never by these cookies.
 */

export interface Session {
  kind: "demo" | "account";
  /** Short non-identifying id, safe for diagnostics. */
  id: string;
  /** Fictional display data (clearly a demo user). */
  user: { displayName: string; initials: string; email: string };
}

export interface AuthProviderStatus {
  /** Email and password sign-in works (ESCALIA_SIGN_IN=tisseria with a BFF, and a session secret in production). */
  providerConfigured: boolean;
  /** The explicit demo entry is available (demo flag and a BFF to sign in to). */
  demoAvailable: boolean;
  /** One-click local sign-in as a fixture user (BFF dev mode, local environments only). */
  devSignInAvailable: boolean;
}

export function getAuthProviderStatus(): AuthProviderStatus {
  return {
    providerConfigured: getServerEnv().accountSignInEnabled,
    demoAvailable: demoEntryAvailable(getServerEnv()),
    devSignInAvailable: devSignInAvailable(getServerEnv()),
  };
}

/** Greeting data from the email: the part before the @ as the name, its first letters as initials. */
export function accountUser(email: string): Session["user"] {
  const local = email.split("@")[0] || email;
  const words = local.split(/[._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words.map((word) => word.charAt(0)).join("") : local;
  const initials = letters.slice(0, 2).toUpperCase();
  return { displayName: local, initials, email };
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  if (getServerEnv().accountSignInEnabled) {
    const account = verifyAccountSessionToken(store.get(COOKIE_NAMES.accountSession)?.value);
    if (account) {
      return { kind: "account", id: "account", user: accountUser(account.email) };
    }
  }
  if (!isDemoModeEnabled()) return null;
  const verified = verifyDemoSessionToken(store.get(COOKIE_NAMES.demoSession)?.value);
  if (!verified) return null;
  return {
    kind: "demo",
    id: verified.id,
    user: { displayName: "Camille Démo", initials: "CD", email: "camille.demo@example.invalid" },
  };
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) {
    throw new ApplicationError("auth.unauthenticated", "Authentication is required");
  }
  return session;
}
