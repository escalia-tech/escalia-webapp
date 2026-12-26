import { cookies } from "next/headers";

import { getLogger } from "@/lib/observability/logger/logger.server";
import { bffCookiesFrom, leaveAccountSession } from "@/server/auth/account-session-cookies";
import { signOut } from "@/server/auth/account-sign-in-core";
import { bffHandler } from "@/server/bff/with-bff";
import { getServerEnv } from "@/server/config/env";

/** Signs out: ends the BFF session (and Tisseria's), then clears the webapp's cookies whatever the BFF answered. */
export const DELETE = bffHandler(
  {
    route: "/api/bff/account/session",
    operation: "account.session.leave",
    mutation: true,
  },
  async () => {
    const env = getServerEnv();
    const store = await cookies();
    if (env.bffBaseUrl) {
      await signOut({
        baseUrl: env.bffBaseUrl,
        signal: AbortSignal.timeout(env.upstreamTimeoutMs),
        cookies: bffCookiesFrom(store),
      });
    }
    leaveAccountSession(store);
    getLogger("account-session", "bff").info("account.session.ended", {});
    return { data: { redirectTo: "/login" } };
  },
);
