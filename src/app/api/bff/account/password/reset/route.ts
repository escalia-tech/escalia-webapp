import { z } from "zod";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { resetPassword } from "@/server/auth/account-sign-in-core";
import { parseJsonBody, publicBffHandler } from "@/server/bff/with-bff";
import { getServerEnv } from "@/server/config/env";

const resetSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(254)),
  code: z.string().trim().min(1).max(16),
  password: z.string().min(1).max(256),
});

/** Sets a new password with the code received by email. */
export const POST = publicBffHandler(
  {
    route: "/api/bff/account/password/reset",
    operation: "account.password.reset",
    mutation: true,
  },
  async ({ request }) => {
    const env = getServerEnv();
    if (!env.accountSignInEnabled || !env.bffBaseUrl) {
      throw new ApplicationError("auth.provider_unavailable", "Email and password sign-in is not configured");
    }
    const values = await parseJsonBody(resetSchema, request);
    const result = await resetPassword(
      {
        baseUrl: env.bffBaseUrl,
        signal: AbortSignal.timeout(env.upstreamTimeoutMs),
      },
      values,
    );
    return { data: result };
  },
);
