import { z } from "zod";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { requestReset } from "@/server/auth/account-sign-in-core";
import { parseJsonBody, publicBffHandler } from "@/server/bff/with-bff";
import { getServerEnv } from "@/server/config/env";

const forgotSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(254)),
});

/** Asks for a reset code by email. The answer never says whether the account exists. */
export const POST = publicBffHandler(
  {
    route: "/api/bff/account/password/forgot",
    operation: "account.password.forgot",
    mutation: true,
  },
  async ({ request }) => {
    const env = getServerEnv();
    if (!env.accountSignInEnabled || !env.bffBaseUrl) {
      throw new ApplicationError("auth.provider_unavailable", "Email and password sign-in is not configured");
    }
    const { email } = await parseJsonBody(forgotSchema, request);
    const outcome = await requestReset(
      {
        baseUrl: env.bffBaseUrl,
        signal: AbortSignal.timeout(env.upstreamTimeoutMs),
      },
      email,
    );
    return { data: { outcome } };
  },
);
