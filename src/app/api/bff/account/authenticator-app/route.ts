import { cookies } from "next/headers";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { bffCookiesFrom } from "@/server/auth/account-session-cookies";
import { readAuthenticatorApp } from "@/server/auth/authenticator-app-core";
import { bffHandler } from "@/server/bff/with-bff";
import { getServerEnv } from "@/server/config/env";

/** Whether the signed-in person uses an authenticator app, and whether Escalia recommends one to them. */
export const GET = bffHandler(
  { route: "/api/bff/account/authenticator-app", operation: "account.authenticator_app.read" },
  async () => {
    const env = getServerEnv();
    if (!env.accountSignInEnabled || !env.bffBaseUrl) {
      throw new ApplicationError("auth.provider_unavailable", "Email and password sign-in is not configured");
    }
    const status = await readAuthenticatorApp({
      baseUrl: env.bffBaseUrl,
      signal: AbortSignal.timeout(env.upstreamTimeoutMs),
      cookies: bffCookiesFrom(await cookies()),
    });
    return { data: status };
  },
);
