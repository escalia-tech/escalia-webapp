import { cookies } from "next/headers";

import { z } from "zod";

import { defaultLocale, isAppLocale } from "@/i18n/routing";
import { COOKIE_NAMES } from "@/lib/cookies";
import { ApplicationError } from "@/lib/observability/errors/application-error";
import { getLogger } from "@/lib/observability/logger/logger.server";
import { safeReturnTo } from "@/lib/return-to";
import { DEMO_USER, demoEntryAvailable } from "@/server/auth/dev-sign-in-core";
import { enterAsFixtureUser, leaveFixtureSession } from "@/server/auth/fixture-session";
import { bffHandler, parseJsonBody, publicBffHandler } from "@/server/bff/with-bff";
import { getServerEnv } from "@/server/config/env";
import { readPreferencesCookie } from "@/server/preferences/preferences-cookie";

const enterSchema = z.object({ locale: z.string().max(10).optional(), returnTo: z.string().max(500).optional() });

/**
 * Demo session entry. Explicit, separate from the (non-functional) sign-in forms: it collects no credential. It signs
 * in to the BFF as the owner of the seeded, fictional demo organization, so the demo is the real product on real data
 * (UX audit C4). It exists only with demo mode on and a BFF configured; otherwise 404 `demo.disabled`.
 */
export const POST = publicBffHandler(
  { route: "/api/bff/demo/session", operation: "demo.session.enter", mutation: true },
  async ({ request }) => {
    const env = getServerEnv();
    if (!demoEntryAvailable(env)) {
      throw new ApplicationError("demo.disabled", "Demo mode is not available in this environment");
    }
    const { locale: requested, returnTo } = await parseJsonBody(enterSchema, request);
    const store = await cookies();

    // Entry language: temporary session override > saved preference > language of the page > default.
    const override = store.get(COOKIE_NAMES.localeSession)?.value;
    const saved = readPreferencesCookie(store.get(COOKIE_NAMES.preferences)?.value).locale;
    const locale = [override, saved, requested].find(isAppLocale) ?? defaultLocale;

    // A demo session must land on the seeded portfolio. Creating an empty organization here would make an unseeded
    // stack look like a valid demo, so only the local developer sign-in path may create one.
    await enterAsFixtureUser(store, DEMO_USER, env, undefined, {
      ensureOrganization: false,
      requireExistingBuilding: true,
    });

    getLogger("demo-session", "bff").info("demo.session.started", { locale, demo: true });
    return { data: { redirectTo: safeReturnTo(returnTo, "/dashboard") } };
  },
);

/** Leaves demo mode: clears the webapp session, the temporary language override and the BFF session cookies. */
export const DELETE = bffHandler(
  { route: "/api/bff/demo/session", operation: "demo.session.leave", mutation: true },
  async () => {
    leaveFixtureSession(await cookies());

    getLogger("demo-session", "bff").info("demo.session.ended", { demo: true });
    return { data: { redirectTo: "/login" } };
  },
);
