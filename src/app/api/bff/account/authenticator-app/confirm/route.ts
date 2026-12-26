import { cookies } from "next/headers";

import { z } from "zod";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { getLogger } from "@/lib/observability/logger/logger.server";
import { bffCookiesFrom } from "@/server/auth/account-session-cookies";
import { confirmAuthenticatorApp } from "@/server/auth/authenticator-app-core";
import { bffHandler, parseJsonBody } from "@/server/bff/with-bff";
import { getServerEnv } from "@/server/config/env";

const confirmSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
});

/** Turns the authenticator app on with the first code it shows. The code is never logged. */
export const POST = bffHandler(
  {
    route: "/api/bff/account/authenticator-app/confirm",
    operation: "account.authenticator_app.confirm",
    mutation: true,
  },
  async ({ request }) => {
    const env = getServerEnv();
    if (!env.accountSignInEnabled || !env.bffBaseUrl) {
      throw new ApplicationError("auth.provider_unavailable", "Email and password sign-in is not configured");
    }
    const { code } = await parseJsonBody(confirmSchema, request);
    const outcome = await confirmAuthenticatorApp(
      {
        baseUrl: env.bffBaseUrl,
        signal: AbortSignal.timeout(env.upstreamTimeoutMs),
        cookies: bffCookiesFrom(await cookies()),
      },
      code,
    );
    getLogger("account-session", "bff").info("account.authenticator_app.confirm_answered", { outcome });
    return { data: { outcome } };
  },
);
