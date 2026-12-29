import { cookies } from "next/headers";

import { z } from "zod";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { getLogger } from "@/lib/observability/logger/logger.server";
import { safeReturnTo } from "@/lib/return-to";
import { bffCookiesFrom, keepBffCookies, openAccountSession } from "@/server/auth/account-session-cookies";
import { signUp } from "@/server/auth/account-sign-in-core";
import { parseJsonBody, publicBffHandler } from "@/server/bff/with-bff";
import { getServerEnv } from "@/server/config/env";

const signUpSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(254)),
  password: z.string().min(8).max(256),
  // The name typed on the form: landlords and tenants then see each other by name, not by email.
  name: z.string().trim().min(1).max(120).optional(),
  returnTo: z.string().max(500).optional(),
});

/**
 * Opens an account with an email and password (BFF in Tisseria mode with account opening on). The answer is the email
 * code step, which the sign-up screen asks for itself: the BFF session holds it, so its cookies are kept here.
 */
export const POST = publicBffHandler(
  {
    route: "/api/bff/account/sign-up",
    operation: "account.sign_up",
    mutation: true,
  },
  async ({ request }) => {
    const env = getServerEnv();
    if (!env.accountSignInEnabled || !env.bffBaseUrl) {
      throw new ApplicationError("auth.provider_unavailable", "Email and password sign-in is not configured");
    }
    const { returnTo, ...values } = await parseJsonBody(signUpSchema, request);
    const store = await cookies();
    const { result, cookies: bffCookies } = await signUp(
      {
        baseUrl: env.bffBaseUrl,
        signal: AbortSignal.timeout(env.upstreamTimeoutMs),
        cookies: bffCookiesFrom(store),
      },
      values,
    );
    keepBffCookies(store, bffCookies, env.secureCookies);
    if (result.outcome === "signedIn") {
      openAccountSession(store, values.email, env.secureCookies);
    }
    getLogger("account-session", "bff").info("account.sign_up.answered", { outcome: result.outcome });
    return { data: { ...result, redirectTo: safeReturnTo(returnTo, "/dashboard") } };
  },
);
