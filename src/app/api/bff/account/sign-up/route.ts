import { z } from "zod";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { signUp } from "@/server/auth/account-sign-in-core";
import { parseJsonBody, publicBffHandler } from "@/server/bff/with-bff";
import { getServerEnv } from "@/server/config/env";

const signUpSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(254)),
  password: z.string().min(8).max(256),
});

/** Opens an account with an email and password (BFF in Tisseria mode with account opening on). */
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
    const values = await parseJsonBody(signUpSchema, request);
    const outcome = await signUp(
      { baseUrl: env.bffBaseUrl, signal: AbortSignal.timeout(env.upstreamTimeoutMs) },
      values,
    );
    return { data: { outcome } };
  },
);
