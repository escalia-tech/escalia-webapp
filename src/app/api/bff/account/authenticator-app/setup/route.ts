import { cookies } from "next/headers";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { getLogger } from "@/lib/observability/logger/logger.server";
import { bffCookiesFrom } from "@/server/auth/account-session-cookies";
import { startAuthenticatorApp } from "@/server/auth/authenticator-app-core";
import { bffHandler } from "@/server/bff/with-bff";
import { getServerEnv } from "@/server/config/env";

/** Starts adding an authenticator app: the QR code and the key go to this screen only and are never logged. */
export const POST = bffHandler(
  { route: "/api/bff/account/authenticator-app/setup", operation: "account.authenticator_app.setup", mutation: true },
  async () => {
    const env = getServerEnv();
    if (!env.accountSignInEnabled || !env.bffBaseUrl) {
      throw new ApplicationError("auth.provider_unavailable", "Email and password sign-in is not configured");
    }
    const setup = await startAuthenticatorApp({
      baseUrl: env.bffBaseUrl,
      signal: AbortSignal.timeout(env.upstreamTimeoutMs),
      cookies: bffCookiesFrom(await cookies()),
    });
    getLogger("account-session", "bff").info("account.authenticator_app.setup_started", {});
    return { data: setup };
  },
);
