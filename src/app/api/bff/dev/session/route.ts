import { cookies } from "next/headers";

import { z } from "zod";

import { ApplicationError } from "@/lib/observability/errors/application-error";
import { safeReturnTo } from "@/lib/return-to";
import { DEV_USERS, devSignInAvailable } from "@/server/auth/dev-sign-in-core";
import { enterAsFixtureUser } from "@/server/auth/fixture-session";
import { parseJsonBody, publicBffHandler } from "@/server/bff/with-bff";
import { getServerEnv } from "@/server/config/env";

const enterSchema = z.object({ user: z.enum(DEV_USERS), returnTo: z.string().max(500).optional() });

/** Local sign-in as a fixture user (BFF dev mode). Refused unless the BFF is configured and the environment is local. */
export const POST = publicBffHandler(
  { route: "/api/bff/dev/session", operation: "dev.session.enter", mutation: true },
  async ({ request }) => {
    const env = getServerEnv();
    if (!devSignInAvailable(env)) {
      throw new ApplicationError("demo.disabled", "Local sign-in is not available in this environment");
    }
    const { user, returnTo } = await parseJsonBody(enterSchema, request);
    await enterAsFixtureUser(await cookies(), user, env);
    return { data: { redirectTo: safeReturnTo(returnTo, "/dashboard") } };
  },
);
