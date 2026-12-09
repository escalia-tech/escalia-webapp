import "server-only";

import { cookies } from "next/headers";

import { getServerEnv } from "@/server/config/env";

import { isId, isToken } from "../schemas/applications.schema";

/** 180 days: an application, its decision and the waitlist fit within it (FR-APP-06 BR-5). */
const MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

/** One cookie per application, so an applicant can follow two listings from the same browser. */
function name(applicationId: string): string {
  return `escalia_app_${applicationId.replaceAll("-", "")}`;
}

/**
 * FR-APP-02 BR-11: the token of the email link is the applicant's only proof. It is kept in an httpOnly cookie, never
 * in the page or in a URL after the first visit, and sent to the BFF in the X-Application-Token header.
 */
export async function keepToken(applicationId: string, token: string): Promise<void> {
  (await cookies()).set(name(applicationId), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: getServerEnv().nodeEnv === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function tokenOf(applicationId: string): Promise<string | undefined> {
  if (!isId(applicationId)) return undefined;
  const value = (await cookies()).get(name(applicationId))?.value;
  return value && isToken(value) ? value : undefined;
}

export function tokenHeader(token: string): Record<string, string> {
  return { "x-application-token": token };
}
