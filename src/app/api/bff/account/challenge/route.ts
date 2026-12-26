import { cookies } from "next/headers";

import { z } from "zod";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { getLogger } from "@/lib/observability/logger/logger.server";
import { safeReturnTo } from "@/lib/return-to";
import { bffCookiesFrom, keepBffCookies, openAccountSession } from "@/server/auth/account-session-cookies";
import { answerChallenge } from "@/server/auth/account-sign-in-core";
import { parseJsonBody, publicBffHandler } from "@/server/bff/with-bff";
import { getServerEnv } from "@/server/config/env";

const answerSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(254)),
  code: z.string().trim().min(1).max(16).optional(),
  newPassword: z.string().min(1).max(256).optional(),
  returnTo: z.string().max(500).optional(),
});

/** Step two: the code Tisseria sent, or the new password it asked for. The pending step lives in the BFF session. */
export const POST = publicBffHandler(
  {
    route: "/api/bff/account/challenge",
    operation: "account.challenge",
    mutation: true,
  },
  async ({ request }) => {
    const env = getServerEnv();
    if (!env.accountSignInEnabled || !env.bffBaseUrl) {
      throw new ApplicationError("auth.provider_unavailable", "Email and password sign-in is not configured");
    }
    const { email, code, newPassword, returnTo } = await parseJsonBody(answerSchema, request);
    const answer = code !== undefined && newPassword === undefined ? { code } : onlyNewPassword(code, newPassword);
    const store = await cookies();
    const { result, cookies: bffCookies } = await answerChallenge(
      {
        baseUrl: env.bffBaseUrl,
        signal: AbortSignal.timeout(env.upstreamTimeoutMs),
        cookies: bffCookiesFrom(store),
      },
      answer,
    );
    keepBffCookies(store, bffCookies, env.secureCookies);
    if (result.outcome === "signedIn") {
      openAccountSession(store, email, env.secureCookies);
    }
    getLogger("account-session", "bff").info("account.challenge.answered", {
      outcome: result.outcome,
    });
    return {
      data: { ...result, redirectTo: safeReturnTo(returnTo, "/dashboard") },
    };
  },
);

/** The new password, when it alone was sent; otherwise the request is invalid. */
function onlyNewPassword(code: string | undefined, newPassword: string | undefined): { newPassword: string } {
  if (code !== undefined || newPassword === undefined) {
    throw new ApplicationError("validation.failed", "Exactly one of code and newPassword", {
      invalidFields: ["code", "newPassword"],
    });
  }
  return { newPassword };
}
