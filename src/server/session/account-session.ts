import "server-only";

import { getServerEnv } from "../config/env";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * The webapp's own session beside the BFF session, for a person signed in with their email and password (HMAC
 * signed, HttpOnly cookie). It only says who to greet: what the person may see and do comes from the BFF and the
 * core on every call, so a stale cookie shows nothing it should not. The email is kept so the account menu can show
 * it; nothing else about the person is stored.
 *
 * Format: a1.<expiresAtEpochSeconds>.<emailBase64url>.<signature>
 */

export const ACCOUNT_SESSION_TTL_SECONDS = 8 * 60 * 60;

const globalStore = globalThis as typeof globalThis & {
  __escaliaAccountSecret?: string;
};

function getSecret(): string | null {
  const env = getServerEnv();
  if (env.sessionSecret) return env.sessionSecret;
  // Production never signs with a made-up secret: account sign-in is off there without SESSION_SECRET.
  if (env.isProduction) return null;
  globalStore.__escaliaAccountSecret ??= randomBytes(32).toString("hex");
  return globalStore.__escaliaAccountSecret;
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function issueAccountSessionToken(email: string, nowMs: number = Date.now()): string {
  const secret = getSecret();
  if (!secret) throw new Error("No secret to sign the account session");
  const expiresAt = Math.floor(nowMs / 1000) + ACCOUNT_SESSION_TTL_SECONDS;
  const payload = `a1.${expiresAt}.${Buffer.from(email, "utf8").toString("base64url")}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyAccountSessionToken(
  token: string | undefined,
  nowMs: number = Date.now(),
): { email: string } | null {
  const secret = getSecret();
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [version, expires, email, signature] = parts as [string, string, string, string];
  if (version !== "a1") return null;

  const expected = Buffer.from(sign(`${version}.${expires}.${email}`, secret));
  const provided = Buffer.from(signature);
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return null;

  const expiresAt = Number(expires);
  if (!Number.isInteger(expiresAt) || expiresAt * 1000 <= nowMs) return null;
  return { email: Buffer.from(email, "base64url").toString("utf8") };
}
