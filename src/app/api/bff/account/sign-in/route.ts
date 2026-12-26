import { cookies } from "next/headers";

import { z } from "zod";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { getLogger } from "@/lib/observability/logger/logger.server";
import { safeReturnTo } from "@/lib/return-to";
import { bffCookiesFrom, keepBffCookies, openAccountSession } from "@/server/auth/account-session-cookies";
import { signIn } from "@/server/auth/account-sign-in-core";
import { parseJsonBody, publicBffHandler } from "@/server/bff/with-bff";
import { getServerEnv } from "@/server/config/env";

const signInSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(254)),
  password: z.string().min(1).max(256),
  returnTo: z.string().max(500).optional(),
});

/**
 * Step one of the email and password sign-in (BFF in Tisseria mode). Answers the outcome the screen shows; on
 * success both sessions are open and the person goes where they were going. Credentials are never logged.
 */
export const POST = publicBffHandler(
  {
    route: "/api/bff/account/sign-in",
    operation: "account.sign_in",
    mutation: true,
  },
  async ({ request }) => {
    const env = getServerEnv();
    if (!env.accountSignInEnabled || !env.bffBaseUrl) {
      throw new ApplicationError("auth.provider_unavailable", "Email and password sign-in is not configured");
    }
    const { email, password, returnTo } = await parseJsonBody(signInSchema, request);
    const store = await cookies();
    const { result, cookies: bffCookies } = await signIn(
      {
        baseUrl: env.bffBaseUrl,
        signal: AbortSignal.timeout(env.upstreamTimeoutMs),
        cookies: bffCookiesFrom(store),
      },
      email,
      password,
    );
    keepBffCookies(store, bffCookies, env.secureCookies);
    if (result.outcome === "signedIn") {
      openAccountSession(store, email, env.secureCookies);
    }
    getLogger("account-session", "bff").info("account.sign_in.answered", {
      outcome: result.outcome,
    });
    return {
      data: { ...result, redirectTo: safeReturnTo(returnTo, "/dashboard") },
    };
  },
);
